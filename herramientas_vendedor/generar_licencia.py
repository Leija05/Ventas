#!/usr/bin/env python3
"""
MiPuesto — Administrador de licencias (SOLO PARA EL VENDEDOR; no lo entregues a tus clientes).

Sin argumentos abre la ventana:      python generar_licencia.py

También funciona por línea de comandos:
  python generar_licencia.py crear-llaves                 (una sola vez)
  python generar_licencia.py token --cliente "Don Pepe" --codigo 1A2B-3C4D-5E6F-7A8B --plan anual
  python generar_licencia.py listar
  python generar_licencia.py desactivar 1A2B-3C4D-5E6F-7A8B
  python generar_licencia.py reactivar  1A2B-3C4D-5E6F-7A8B
  python generar_licencia.py eliminar   1A2B-3C4D-5E6F-7A8B
  python generar_licencia.py estado                       (revisa tus llaves)

Planes: demo (7 días), trimestral (3 meses), semestral (6 meses), anual (12 meses), permanente.

Todo se guarda en tu carpeta de usuario (~/.mipuesto_vendedor), fuera del proyecto:
  llave_privada.pem  tu llave secreta (respáldala; sin ella no puedes generar más licencias)
  clientes.json      tus clientes y sus licencias
  revocados.json     lista de licencias desactivadas, para publicar (solo contiene identificadores)

Requiere: pip install cryptography
"""
import argparse
import base64
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

HOME = Path(os.environ.get("MIPUESTO_VENDEDOR_DIR", Path.home() / ".mipuesto_vendedor"))
PRIVATE_FILE = HOME / "llave_privada.pem"
PUBLIC_COPY = HOME / "llave_publica.txt"
REGISTRY_FILE = HOME / "clientes.json"
REVOKED_FILE = HOME / "revocados.json"
CONFIG_FILE = HOME / "config.json"
LEGACY_CSV = HOME / "ventas.csv"
PUBLIC_MODULE = Path(__file__).resolve().parent.parent / "admmoney-backend" / "app" / "core" / "public_key.py"

CODE_RE = re.compile(r"[0-9A-F]{4}(?:-[0-9A-F]{4}){3}")
EXPIRING_DAYS = 7

# clave: (nombre, descripción corta, meses, días)
PLANS = {
    "demo": ("Demo", "7 días", None, 7),
    "trimestral": ("Trimestral", "3 meses", 3, None),
    "semestral": ("Semestral", "6 meses", 6, None),
    "anual": ("Anual", "12 meses", 12, None),
    "permanente": ("Permanente", "No vence", None, None),
}


class LicenseError(Exception):
    """Error que se muestra al vendedor (en consola o en la ventana)."""


class AlreadyExists(LicenseError):
    def __init__(self, record: dict):
        super().__init__(f"El código {record['codigo']} ya tiene una licencia ({record['cliente']}).")
        self.record = record


# ================================================================== utilidades

def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def today() -> date:
    return date.today()


def add_months(start: date, months: int) -> date:
    month_index = start.month - 1 + months
    year, month = start.year + month_index // 12, month_index % 12 + 1
    last_day = (date(year + (month == 12), month % 12 + 1, 1) - timedelta(days=1)).day
    return date(year, month, min(start.day, last_day))


def expiry_for(plan: str, start: date | None = None, dias: int | None = None) -> date | None:
    """Fecha en que vence un plan (None = no vence)."""
    start = start or today()
    if dias is not None:
        if dias < 1:
            raise LicenseError("Los días deben ser 1 o más.")
        return start + timedelta(days=dias)
    if plan not in PLANS:
        raise LicenseError(f"Plan desconocido «{plan}». Usa: {', '.join(PLANS)}.")
    _, _, months, days = PLANS[plan]
    if months:
        return add_months(start, months)
    if days:
        return start + timedelta(days=days)
    return None


def pretty_date(iso: str | None) -> str:
    if not iso:
        return "—"
    return date.fromisoformat(iso).strftime("%d/%m/%Y")


def normalize_code(codigo: str) -> str:
    codigo = codigo.strip().upper()
    if not CODE_RE.fullmatch(codigo):
        raise LicenseError("El código de instalación debe verse así: 1A2B-3C4D-5E6F-7A8B")
    return codigo


def extract_code(text: str) -> str | None:
    """Busca un código de instalación dentro de cualquier texto (por ejemplo, del portapapeles)."""
    found = CODE_RE.search(text.upper())
    return found.group(0) if found else None


# ================================================================== llaves

def load_private() -> Ed25519PrivateKey:
    if not PRIVATE_FILE.exists():
        raise LicenseError("Todavía no tienes llaves. Presiona «Crear llaves» (solo la primera vez).")
    return serialization.load_pem_private_key(PRIVATE_FILE.read_bytes(), password=None)


def public_b64() -> str:
    """Llave pública (base64) que corresponde a tu llave privada."""
    return base64.b64encode(load_private().public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw)).decode()


def project_public_b64() -> str | None:
    """Llave pública escrita hoy en el proyecto; None si no se encuentra el archivo."""
    if not PUBLIC_MODULE.exists():
        return None
    found = re.search(r'PUBLIC_KEY_B64 = "(.*)"', PUBLIC_MODULE.read_text(encoding="utf-8"))
    return found.group(1) if found else ""


def key_status() -> tuple[str, str]:
    """(nivel, mensaje) con nivel ok / warn / error."""
    if not PRIVATE_FILE.exists():
        return "error", "Sin llaves: presiona «Crear llaves» antes de generar licencias."
    mine, project = public_b64(), project_public_b64()
    if project is None:
        return "warn", "No encuentro el proyecto junto a esta herramienta. Copia tu llave pública al servidor (LICENSE_PUBLIC_KEY)."
    if project == "":
        return "warn", "La llave pública del proyecto está vacía: sincronízala y redespliega el backend."
    if project != mine:
        return "warn", "La llave pública del proyecto NO coincide con tu llave privada: sincronízala y redespliega el backend."
    return "ok", "Llaves correctas. El servidor del cliente debe tener este mismo proyecto desplegado."


def create_keys() -> str:
    """Crea la llave privada si no existe y sincroniza la pública con el proyecto."""
    if PRIVATE_FILE.exists():
        msg = "Ya tenías llave privada; se reutilizó."
    else:
        key = Ed25519PrivateKey.generate()
        HOME.mkdir(parents=True, exist_ok=True)
        PRIVATE_FILE.write_bytes(key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        try:
            os.chmod(PRIVATE_FILE, 0o600)
        except OSError:
            pass
        msg = f"Llave privada creada en {PRIVATE_FILE}\n(NO la compartas y respáldala)."
    public = public_b64()
    HOME.mkdir(parents=True, exist_ok=True)
    PUBLIC_COPY.write_text(public + "\n", encoding="utf-8")
    if PUBLIC_MODULE.exists():
        text = PUBLIC_MODULE.read_text(encoding="utf-8")
        PUBLIC_MODULE.write_text(
            re.sub(r'PUBLIC_KEY_B64 = ".*"', f'PUBLIC_KEY_B64 = "{public}"', text), encoding="utf-8")
        return (f"{msg}\n\nLlave pública escrita en el proyecto:\n{PUBLIC_MODULE}\n\n"
                "SIGUIENTE PASO: redespliega el backend con ese archivo. Si no, el sistema del "
                "cliente dirá que no está preparado para activarse.")
    return (f"{msg}\n\nNo encontré el proyecto junto a esta herramienta, así que guardé tu llave pública en:\n"
            f"{PUBLIC_COPY}\n\nPégala en admmoney-backend/app/core/public_key.py (PUBLIC_KEY_B64) o en la "
            "variable de entorno LICENSE_PUBLIC_KEY del servidor.")


# ================================================================== registro de clientes

def _empty_registry() -> dict:
    return {"version": 2, "clientes": [], "revocadas": []}


def _import_legacy_csv() -> dict:
    """Trae al registro las ventas anotadas por la versión anterior (sin token guardado)."""
    import csv
    reg = _empty_registry()
    if LEGACY_CSV.exists():
        with LEGACY_CSV.open(encoding="utf-8", newline="") as f:
            for row in csv.reader(f):
                if len(row) < 4 or not CODE_RE.fullmatch(row[2].strip().upper()):
                    continue
                vence = None if row[3] == "permanente" else row[3]
                reg["clientes"].append({
                    "id": None, "cliente": row[1], "codigo": row[2].strip().upper(),
                    "plan": "permanente" if vence is None else "personalizado",
                    "emitido": row[0], "vence": vence, "estado": "activa", "token": None})
    return reg


def load_registry() -> dict:
    if not REGISTRY_FILE.exists():
        reg = _import_legacy_csv()
        if reg["clientes"]:
            save_registry(reg)
        return reg
    try:
        reg = json.loads(REGISTRY_FILE.read_text(encoding="utf-8"))
        reg.setdefault("clientes", [])
        reg.setdefault("revocadas", [])
        return reg
    except (json.JSONDecodeError, OSError) as e:
        raise LicenseError(f"No pude leer {REGISTRY_FILE} ({e}). Revisa o restaura ese archivo; no lo borré.")


def save_registry(reg: dict) -> None:
    """Guarda el registro (con respaldo) y regenera la lista pública de licencias desactivadas."""
    HOME.mkdir(parents=True, exist_ok=True)
    if REGISTRY_FILE.exists():
        (HOME / "clientes.json.bak").write_bytes(REGISTRY_FILE.read_bytes())
    tmp = REGISTRY_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(reg, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(REGISTRY_FILE)
    # Solo identificadores: así el archivo se puede publicar sin exponer nombres de clientes.
    ids = sorted({r["id"] for r in reg["revocadas"] if r.get("id")})
    REVOKED_FILE.write_text(json.dumps(
        {"actualizado": datetime.now().isoformat(timespec="seconds"), "revocadas": ids}, indent=2), encoding="utf-8")


def find_record(reg: dict, codigo: str) -> dict | None:
    codigo = codigo.strip().upper()
    return next((r for r in reg["clientes"] if r["codigo"] == codigo), None)


def status_of(rec: dict) -> str:
    """activa / por_vencer / vencida / desactivada"""
    if rec.get("estado") == "desactivada":
        return "desactivada"
    if not rec.get("vence"):
        return "activa"
    left = (date.fromisoformat(rec["vence"]) - today()).days
    if left < 0:
        return "vencida"
    return "por_vencer" if left <= EXPIRING_DAYS else "activa"


STATUS_LABEL = {"activa": "Activa", "por_vencer": "Por vencer", "vencida": "Vencida", "desactivada": "Desactivada"}


def days_left(rec: dict) -> int | None:
    return (date.fromisoformat(rec["vence"]) - today()).days if rec.get("vence") else None


def _revoke(reg: dict, rec: dict, motivo: str) -> None:
    if rec.get("id") and not any(r["id"] == rec["id"] for r in reg["revocadas"]):
        reg["revocadas"].append({"id": rec["id"], "cliente": rec["cliente"], "codigo": rec["codigo"],
                                 "fecha": today().isoformat(), "motivo": motivo})


def issue(cliente: str, codigo: str, plan: str, dias: int | None = None, renovar: bool = False) -> dict:
    """Genera la licencia, la guarda en el registro y devuelve el registro del cliente."""
    cliente = " ".join(cliente.split())
    if not cliente:
        raise LicenseError("Escribe el nombre del cliente.")
    if len(cliente) > 60:
        raise LicenseError("El nombre del cliente es muy largo (máximo 60 caracteres).")
    codigo = normalize_code(codigo)
    vence = expiry_for(plan, dias=dias)
    key = load_private()
    reg = load_registry()
    previous = find_record(reg, codigo)
    if previous and not renovar:
        raise AlreadyExists(previous)

    data = {"id": secrets.token_hex(6), "cliente": cliente, "codigo": codigo,
            "plan": plan if dias is None else "personalizado",
            "emitido": today().isoformat(), "vence": vence.isoformat() if vence else None}
    message = "MP1." + b64(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode())
    token = f"{message}.{b64(key.sign(message.encode()))}"
    record = {**data, "estado": "activa", "token": token}

    if previous:  # la licencia anterior deja de valer
        _revoke(reg, previous, "renovada")
        reg["clientes"].remove(previous)
    reg["clientes"].append(record)
    save_registry(reg)
    return record


def _require_manageable(rec: dict | None) -> dict:
    if rec is None:
        raise LicenseError("No encontré ese cliente.")
    if not rec.get("id"):
        raise LicenseError("Esta licencia es de la versión anterior y no se guardó su token, así que no se puede "
                           "desactivar. Renuévala para poder administrarla.")
    return rec


def _remote_suspend(codigo: str, suspended: bool) -> bool:
    """Si tu servidor está configurado, bloquea/desbloquea al instante al cliente allá. Nunca falla la operación local."""
    try:
        _api("POST", f"/api/license/admin/clients/{codigo}/suspend", {"suspended": suspended})
        return True
    except LicenseError:
        return False


def deactivate(codigo: str) -> dict:
    reg = load_registry()
    rec = _require_manageable(find_record(reg, codigo))
    rec["estado"] = "desactivada"
    _revoke(reg, rec, "desactivada")
    save_registry(reg)
    rec["bloqueo_remoto"] = _remote_suspend(rec["codigo"], True)
    return rec


def reactivate(codigo: str) -> dict:
    reg = load_registry()
    rec = _require_manageable(find_record(reg, codigo))
    rec["estado"] = "activa"
    reg["revocadas"] = [r for r in reg["revocadas"] if r.get("id") != rec["id"]]
    save_registry(reg)
    rec["bloqueo_remoto"] = _remote_suspend(rec["codigo"], False)
    return rec


def delete(codigo: str, revocar: bool = True) -> dict:
    """Quita al cliente del registro. Con revocar=True su licencia vigente queda desactivada."""
    reg = load_registry()
    rec = find_record(reg, codigo)
    if rec is None:
        raise LicenseError("No encontré ese cliente.")
    if revocar and rec.get("id") and rec.get("estado") != "desactivada":
        _revoke(reg, rec, "eliminada")
    reg["clientes"].remove(rec)
    save_registry(reg)
    return rec


def message_for_client(rec: dict) -> str:
    plan = PLANS.get(rec["plan"], (rec["plan"].capitalize(),))[0]
    vigencia = f"vence el {pretty_date(rec['vence'])}" if rec.get("vence") else "no vence"
    return (f"Hola {rec['cliente']}, esta es tu licencia de MiPuesto (plan {plan}, {vigencia}).\n"
            f"Pégala en la pantalla «Activa tu sistema» y presiona Activar:\n\n{rec['token']}")


def load_config() -> dict:
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def save_config(cfg: dict) -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


# ================================================================== pedidos de compra

def _server() -> tuple[str, str]:
    cfg = load_config()
    url = (cfg.get("server_url") or "").strip().rstrip("/")
    key = (cfg.get("admin_key") or "").strip()
    if not url or not key:
        raise LicenseError("Configura primero la dirección del servidor y tu llave de administrador "
                           "(botón «Pedidos» → Conexión, o el comando «servidor»).")
    return url, key


def _api(method: str, path: str, payload: dict | None = None) -> dict:
    url, key = _server()
    req = urllib.request.Request(url + path, method=method, headers={"X-Admin-Key": key, "Content-Type": "application/json"},
                                 data=json.dumps(payload).encode() if payload is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:  # Render gratis puede tardar en despertar
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read().decode()).get("detail")
        except Exception:
            detail = None
        raise LicenseError(detail or f"El servidor respondió con error {e.code}.")
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise LicenseError("No se pudo conectar con el servidor. Revisa la dirección y tu conexión.")


def fetch_orders() -> list[dict]:
    return _api("GET", "/api/license/admin/orders")["orders"]


def deliver_order(order: dict, cliente: str | None = None) -> dict:
    """Genera la licencia del pedido y la deja en el servidor para que el cliente se active solo."""
    nombre = (cliente or order.get("name") or "").strip() or "Cliente"
    existing = find_record(load_registry(), order["install_code"])
    rec = issue(nombre, order["install_code"], order["plan"], renovar=bool(existing))
    _api("POST", f"/api/license/admin/orders/{order['id']}/deliver", {"token": rec["token"]})
    return rec


ORDER_STATUS = {"pendiente": "Por cobrar / confirmar", "pagado": "Pagado: entregar", "entregado": "Entregado"}


# ================================================================== ventana

def run_gui() -> None:
    import tkinter as tk
    from tkinter import font as tkfont
    from tkinter import messagebox, ttk
    App = _build_app(tk, tkfont, messagebox, ttk)
    root = tk.Tk()
    App(root)
    root.mainloop()


def _build_app(tk, tkfont, messagebox, ttk):
    INK, MUTED, BG, CARD, LINE = "#111827", "#6B7280", "#F3F4F6", "#FFFFFF", "#E5E7EB"
    ACCENT, ACCENT_DK, ACCENT_LT = "#EA580C", "#C2410C", "#FFEDD5"
    TONES = {"ok": ("#DCFCE7", "#166534"), "warn": ("#FEF3C7", "#92400E"), "error": ("#FEE2E2", "#991B1B"),
             "activa": ("#DCFCE7", "#166534"), "por_vencer": ("#FEF3C7", "#92400E"),
             "vencida": ("#FEE2E2", "#991B1B"), "desactivada": ("#E5E7EB", "#374151"), "total": ("#DBEAFE", "#1E40AF")}

    class PlanPicker(tk.Frame):
        """Botones de plan (Demo, Trimestral, ...) con la fecha de vencimiento resultante."""

        def __init__(self, parent, fonts, on_change=None, default="anual"):
            super().__init__(parent, bg=CARD)
            self.var = tk.StringVar(value=default)
            self.on_change = on_change
            for i, (key, (name, desc, _m, _d)) in enumerate(PLANS.items()):
                btn = tk.Radiobutton(
                    self, text=f"{name}\n{desc}", value=key, variable=self.var, indicatoron=False,
                    command=self._changed, font=fonts["small"], bg="#F9FAFB", fg=INK, selectcolor=ACCENT_LT,
                    activebackground=ACCENT_LT, activeforeground=INK, relief="flat", bd=0, pady=7,
                    highlightthickness=1, highlightbackground=LINE, highlightcolor=ACCENT, cursor="hand2")
                span = 2 if key == "permanente" else 1
                btn.grid(row=i // 2, column=(i % 2) if span == 1 else 0, columnspan=span, sticky="ew",
                         padx=3, pady=3)
            self.columnconfigure((0, 1), weight=1, uniform="plan")
            self.preview = tk.Label(self, bg=CARD, fg=MUTED, font=fonts["small"], anchor="w")
            self.preview.grid(row=3, column=0, columnspan=2, sticky="w", padx=3, pady=(6, 0))
            self._changed()

        def _changed(self):
            vence = expiry_for(self.var.get())
            self.preview.config(text=f"Vence el {pretty_date(vence.isoformat())}" if vence else "La licencia no vence nunca")
            if self.on_change:
                self.on_change()

        def get(self) -> str:
            return self.var.get()

        def set(self, key: str) -> None:
            self.var.set(key)
            self._changed()

    class App:
        def __init__(self, root):
            self.root = root
            root.title("MiPuesto — Administrador de licencias")
            root.configure(bg=BG)
            root.geometry("1200x840")
            root.minsize(1080, 800)
            if sys.platform == "win32":
                try:
                    import ctypes
                    ctypes.windll.shcore.SetProcessDpiAwareness(1)
                except Exception:
                    pass
            self._fonts()
            self._styles()
            self.selected: str | None = None
            self.registry: dict = _empty_registry()
            self._build()
            self.refresh()
            self.cliente_entry.focus()
            root.bind("<Return>", self._on_return)

        # ------------------------------------------------------------ estilo
        def _fonts(self):
            base = tkfont.nametofont("TkDefaultFont").actual("family")
            family = "Segoe UI" if sys.platform == "win32" else base
            mono = "Consolas" if sys.platform == "win32" else tkfont.nametofont("TkFixedFont").actual("family")
            self.f = {
                "base": (family, 10), "small": (family, 9), "bold": (family, 10, "bold"),
                "section": (family, 12, "bold"), "title": (family, 18, "bold"), "chip": (family, 18, "bold"),
                "mono": (mono, 11, "bold"), "monosmall": (mono, 9),
            }

        def _styles(self):
            s = ttk.Style(self.root)
            if "clam" in s.theme_names():
                s.theme_use("clam")
            s.configure(".", font=self.f["base"], background=CARD, foreground=INK)
            s.configure("TFrame", background=CARD)
            s.configure("TLabel", background=CARD, foreground=INK)
            s.configure("TEntry", padding=7, fieldbackground="white", bordercolor=LINE, lightcolor=LINE, darkcolor=LINE)
            s.map("TEntry", bordercolor=[("focus", ACCENT)], lightcolor=[("focus", ACCENT)], darkcolor=[("focus", ACCENT)])
            s.configure("TCombobox", padding=5, fieldbackground="white")
            s.configure("Primary.TButton", background=ACCENT, foreground="white", font=self.f["bold"],
                        padding=(16, 10), borderwidth=0, focusthickness=0)
            s.map("Primary.TButton", background=[("active", ACCENT_DK), ("disabled", "#FDBA74")],
                  foreground=[("disabled", "white")])
            s.configure("Ghost.TButton", background="#EEF0F3", foreground=INK, padding=(12, 7), borderwidth=0, focusthickness=0)
            s.map("Ghost.TButton", background=[("active", "#DDE1E7"), ("disabled", "#F5F6F8")], foreground=[("disabled", "#9CA3AF")])
            s.configure("Danger.TButton", background="#FEE2E2", foreground="#991B1B", padding=(12, 7), borderwidth=0, focusthickness=0)
            s.map("Danger.TButton", background=[("active", "#FECACA"), ("disabled", "#F5F6F8")], foreground=[("disabled", "#9CA3AF")])
            s.configure("Treeview", rowheight=30, background="white", fieldbackground="white", borderwidth=0, font=self.f["base"])
            s.map("Treeview", background=[("selected", ACCENT_LT)], foreground=[("selected", INK)])
            s.configure("Treeview.Heading", font=self.f["bold"], background="#F3F4F6", foreground=MUTED,
                        relief="flat", padding=(8, 7))
            s.map("Treeview.Heading", background=[("active", "#E5E7EB")])

        # ------------------------------------------------------------ construcción
        def _card(self, parent, title=None, **pack):
            outer = tk.Frame(parent, bg=LINE)
            inner = tk.Frame(outer, bg=CARD, padx=18, pady=14)
            inner.pack(fill="both", expand=True, padx=1, pady=1)
            if title:
                tk.Label(inner, text=title, font=self.f["section"], bg=CARD, fg=INK).pack(anchor="w", pady=(0, 10))
            return outer, inner

        def _build(self):
            root = self.root
            head = tk.Frame(root, bg=ACCENT)
            head.pack(fill="x")
            tk.Label(head, text="MiPuesto · Licencias", font=self.f["title"], bg=ACCENT, fg="white").pack(side="left", padx=24, pady=16)
            tk.Label(head, text="Genera, renueva y administra las licencias de tus clientes", font=self.f["small"],
                     bg=ACCENT, fg="#FFEDD5").pack(side="left", pady=(8, 0))

            foot = tk.Frame(root, bg=BG)
            foot.pack(side="bottom", fill="x", padx=20, pady=(0, 14))
            self.key_bar = tk.Label(foot, anchor="w", justify="left", padx=12, pady=7, font=self.f["small"])
            self.key_bar.pack(side="left", fill="x", expand=True)
            for text, cmd in (("Pedidos de compra", self.show_orders), ("Desactivación…", self.show_help), ("Copiar llave pública", self.copy_public),
                              ("Llaves", self.sync_keys)):
                ttk.Button(foot, text=text, style="Ghost.TButton", command=cmd).pack(side="right", padx=(6, 0))

            body = tk.Frame(root, bg=BG)
            body.pack(fill="both", expand=True, padx=20, pady=16)
            body.columnconfigure(1, weight=1)
            body.rowconfigure(0, weight=1)

            left = tk.Frame(body, bg=BG, width=400)
            left.grid(row=0, column=0, sticky="ns", padx=(0, 16))
            left.pack_propagate(False)
            right = tk.Frame(body, bg=BG)
            right.grid(row=0, column=1, sticky="nsew")

            self._build_new(left)
            self._build_clients(right)

        def _build_new(self, parent):
            outer, card = self._card(parent, "Nueva licencia")
            outer.pack(fill="x")
            self.cliente, self.codigo = tk.StringVar(), tk.StringVar()

            ttk.Label(card, text="Cliente").pack(anchor="w")
            self.cliente_entry = ttk.Entry(card, textvariable=self.cliente, font=self.f["base"])
            self.cliente_entry.pack(fill="x", pady=(3, 12))

            ttk.Label(card, text="Código de instalación").pack(anchor="w")
            row = tk.Frame(card, bg=CARD)
            row.pack(fill="x", pady=(3, 0))
            ttk.Entry(row, textvariable=self.codigo, font=self.f["mono"]).pack(side="left", fill="x", expand=True)
            ttk.Button(row, text="Pegar", style="Ghost.TButton", command=self.paste_code).pack(side="left", padx=(6, 0))
            self.code_hint = tk.Label(card, anchor="w", bg=CARD, font=self.f["small"])
            self.code_hint.pack(fill="x", pady=(3, 12))

            ttk.Label(card, text="Plan").pack(anchor="w", pady=(0, 4))
            self.plans = PlanPicker(card, self.f, default="anual")
            self.plans.pack(fill="x")

            self.generate_btn = ttk.Button(card, text="Generar licencia", style="Primary.TButton", command=self.generate)
            self.generate_btn.pack(fill="x", pady=(14, 0))

            self._guard = False
            self._last_code = ""
            self.codigo.trace_add("write", self._on_code_change)
            self.cliente.trace_add("write", lambda *_: self._update_form())

            outer2, tok = self._card(parent, "Licencia generada")
            outer2.pack(fill="both", expand=True, pady=(14, 0))
            self.token_box = tk.Text(tok, height=4, wrap="char", font=self.f["monosmall"], relief="flat", bg="#F9FAFB",
                                     highlightthickness=1, highlightbackground=LINE, padx=8, pady=8)
            self.token_box.pack(fill="both", expand=True)
            self._set_token_text("")
            self.token_info = tk.Label(tok, text="Aún no generas ninguna licencia.", anchor="w", justify="left",
                                       bg=CARD, fg=MUTED, font=self.f["small"], wraplength=340)
            self.token_info.pack(fill="x", pady=(8, 8))
            btns = tk.Frame(tok, bg=CARD)
            btns.pack(fill="x")
            self.copy_token_btn = ttk.Button(btns, text="Copiar token", style="Ghost.TButton", command=lambda: self.copy(self.shown, "Token"))
            self.copy_token_btn.pack(side="left")
            self.copy_msg_btn = ttk.Button(btns, text="Copiar mensaje para el cliente", style="Ghost.TButton",
                                           command=lambda: self.copy(self.shown, "Mensaje", message=True))
            self.copy_msg_btn.pack(side="left", padx=(6, 0))
            self.shown: dict | None = None
            self._update_form()

        def _build_clients(self, parent):
            chips = tk.Frame(parent, bg=BG)
            chips.pack(fill="x", pady=(0, 14))
            self.chip_vars = {}
            for i, (key, label) in enumerate((("total", "Clientes"), ("activa", "Activas"), ("por_vencer", "Por vencer"),
                                              ("vencida", "Vencidas"), ("desactivada", "Desactivadas"))):
                bg, fg = TONES[key]
                box = tk.Frame(chips, bg=bg, padx=14, pady=8)
                box.grid(row=0, column=i, sticky="ew", padx=(0 if i == 0 else 8, 0))
                chips.columnconfigure(i, weight=1, uniform="chip")
                var = tk.StringVar(value="0")
                self.chip_vars[key] = var
                tk.Label(box, textvariable=var, font=self.f["chip"], bg=bg, fg=fg).pack(anchor="w")
                tk.Label(box, text=label, font=self.f["small"], bg=bg, fg=fg).pack(anchor="w")

            outer, card = self._card(parent)
            outer.pack(fill="both", expand=True)
            bar = tk.Frame(card, bg=CARD)
            bar.pack(fill="x", pady=(0, 10))
            tk.Label(bar, text="Clientes", font=self.f["section"], bg=CARD, fg=INK).pack(side="left")
            self.filter_var = tk.StringVar(value="Todos")
            combo = ttk.Combobox(bar, textvariable=self.filter_var, state="readonly", width=13,
                                 values=["Todos", "Activas", "Por vencer", "Vencidas", "Desactivadas"])
            combo.pack(side="right")
            combo.bind("<<ComboboxSelected>>", lambda _e: self.refresh_table())
            self.search_var = tk.StringVar()
            self.search_entry = ttk.Entry(bar, textvariable=self.search_var, width=22)
            self.search_entry.pack(side="right", padx=(0, 8))
            tk.Label(bar, text="Buscar", bg=CARD, fg=MUTED, font=self.f["small"]).pack(side="right", padx=(0, 6))
            self.search_var.trace_add("write", lambda *_: self.refresh_table())

            wrap = tk.Frame(card, bg=CARD)
            wrap.pack(fill="both", expand=True)
            cols = (("cliente", "Cliente", 190), ("plan", "Plan", 95), ("codigo", "Código", 185),
                    ("vence", "Vence", 100), ("estado", "Estado", 105))
            self.tree = ttk.Treeview(wrap, columns=[c[0] for c in cols], show="headings", selectmode="browse")
            for key, title, width in cols:
                self.tree.heading(key, text=title, anchor="w")
                self.tree.column(key, width=width, anchor="w", stretch=key == "cliente")
            scroll = ttk.Scrollbar(wrap, orient="vertical", command=self.tree.yview)
            self.tree.configure(yscrollcommand=scroll.set)
            self.tree.pack(side="left", fill="both", expand=True)
            scroll.pack(side="right", fill="y")
            for key, (_bg, fg) in TONES.items():
                self.tree.tag_configure(key, foreground=fg)
            self.tree.bind("<<TreeviewSelect>>", self._on_select)
            self.tree.bind("<Double-1>", lambda _e: self.show_selected())
            for ev in ("<Button-3>", "<Button-2>"):
                self.tree.bind(ev, self._context_menu)
            self.empty = tk.Label(wrap, text="Aún no hay clientes.\nGenera la primera licencia con el formulario de la izquierda.",
                                  bg="white", fg=MUTED, font=self.f["base"], justify="center")

            self.detail = tk.Label(card, anchor="w", justify="left", bg=CARD, fg=MUTED, font=self.f["small"],
                                   text="Selecciona un cliente para ver sus opciones.")
            self.detail.pack(fill="x", pady=(10, 8))
            actions = tk.Frame(card, bg=CARD)
            actions.pack(fill="x")
            self.btn_show = ttk.Button(actions, text="Ver / copiar token", style="Ghost.TButton", command=self.show_selected)
            self.btn_renew = ttk.Button(actions, text="Renovar…", style="Ghost.TButton", command=self.renew)
            self.btn_toggle = ttk.Button(actions, text="Desactivar", style="Ghost.TButton", command=self.toggle_active)
            self.btn_delete = ttk.Button(actions, text="Eliminar", style="Danger.TButton", command=self.remove)
            for b in (self.btn_show, self.btn_renew, self.btn_toggle):
                b.pack(side="left", padx=(0, 6))
            self.btn_delete.pack(side="right")
            self.menu = tk.Menu(self.root, tearoff=0)
            self.menu.add_command(label="Ver / copiar token", command=self.show_selected)
            self.menu.add_command(label="Renovar…", command=self.renew)
            self.menu.add_command(label="Desactivar / reactivar", command=self.toggle_active)
            self.menu.add_separator()
            self.menu.add_command(label="Eliminar", command=self.remove)

        # ------------------------------------------------------------ formulario
        def _on_code_change(self, *_):
            if self._guard:
                return
            raw = self.codigo.get()
            found = extract_code(raw)
            if found:
                clean = found
            elif len(raw) > 19:  # texto largo sin código (p. ej. pegaron otra cosa): se rechaza
                clean = self._last_code
            else:
                digits = re.sub(r"[^0-9A-F]", "", raw.upper())[:16]
                clean = "-".join(digits[i:i + 4] for i in range(0, len(digits), 4))
            if clean != raw:
                self._guard = True
                self.codigo.set(clean)
                self._guard = False
            self._last_code = clean
            self._update_form()

        def _update_form(self):
            code = self.codigo.get()
            valid = bool(CODE_RE.fullmatch(code))
            n = len(re.sub("-", "", code))
            if valid:
                self.code_hint.config(text="✓ Código válido", fg=TONES["ok"][1])
            elif n:
                self.code_hint.config(text=f"Faltan caracteres ({n} de 16)", fg=MUTED)
            else:
                self.code_hint.config(text="Es el código que ve el cliente en «Activa tu sistema».", fg=MUTED)
            ready = valid and bool(self.cliente.get().strip())
            self.generate_btn.state(["!disabled"] if ready else ["disabled"])
            has = self.shown is not None
            for b in (self.copy_token_btn, self.copy_msg_btn):
                b.state(["!disabled"] if has else ["disabled"])

        def paste_code(self):
            try:
                text = self.root.clipboard_get()
            except tk.TclError:
                text = ""
            found = extract_code(text)
            if found:
                self.codigo.set(found)
            else:
                messagebox.showinfo("Pegar código", "El portapapeles no contiene un código de instalación (formato 1A2B-3C4D-5E6F-7A8B).")

        def _on_return(self, _e):
            if "disabled" not in self.generate_btn.state() and self.root.focus_get() is not self.search_entry:
                self.generate()

        # ------------------------------------------------------------ acciones
        def generate(self):
            level, msg = key_status()
            if level == "error":
                messagebox.showerror("Faltan las llaves", msg)
                return
            if level == "warn" and not messagebox.askyesno(
                    "Revisa tus llaves", f"{msg}\n\nSi generas la licencia ahora, es posible que el sistema del cliente "
                                          "la rechace.\n\n¿Generar de todos modos?"):
                return
            plan = self.plans.get()
            try:
                try:
                    rec = issue(self.cliente.get(), self.codigo.get(), plan)
                except AlreadyExists as e:
                    old = e.record
                    if not messagebox.askyesno(
                            "Este código ya tiene licencia",
                            f"Ya existe una licencia para {old['codigo']}:\n\n  Cliente: {old['cliente']}\n"
                            f"  Plan: {PLANS.get(old['plan'], (old['plan'],))[0]}\n  Vence: {pretty_date(old['vence'])}\n\n"
                            "¿Renovarla con el plan elegido? La licencia anterior dejará de valer."):
                        return
                    rec = issue(self.cliente.get(), self.codigo.get(), plan, renovar=True)
            except LicenseError as e:
                messagebox.showerror("No se pudo generar", str(e))
                return
            self.cliente.set("")
            self.codigo.set("")
            self.display(rec, copy_now=True)
            self.refresh(select=rec["codigo"])

        def display(self, rec: dict, copy_now: bool = False):
            self.shown = rec
            if not rec.get("token"):
                self.shown = None
                self._set_token_text("")
                self.token_info.config(text="Esta licencia es de la versión anterior y no se guardó su token. Renuévala para generar uno nuevo.")
                self._update_form()
                return
            self._set_token_text(rec["token"])
            plan = PLANS.get(rec["plan"], (rec["plan"].capitalize(),))[0]
            vig = f"vence el {pretty_date(rec['vence'])}" if rec.get("vence") else "no vence"
            self.token_info.config(text=f"{rec['cliente']} · plan {plan} · {vig}", fg=INK)
            self._update_form()
            if copy_now:
                self.root.clipboard_clear()
                self.root.clipboard_append(message_for_client(rec))
                self.token_info.config(text=f"{rec['cliente']} · plan {plan} · {vig}\n✓ Ya copié el mensaje para el cliente: pégalo en WhatsApp o correo.")

        def copy(self, rec, what, message=False):
            if not rec:
                return
            self.root.clipboard_clear()
            self.root.clipboard_append(message_for_client(rec) if message else rec["token"])
            self.token_info.config(text=f"{rec['cliente']} · ✓ {what} copiado al portapapeles.")

        def _set_token_text(self, text):
            self.token_box.configure(state="normal")
            self.token_box.delete("1.0", "end")
            self.token_box.insert("1.0", text)
            self.token_box.configure(state="disabled")

        def current(self) -> dict | None:
            return find_record(self.registry, self.selected) if self.selected else None

        def show_selected(self):
            rec = self.current()
            if rec:
                self.display(rec)

        def renew(self):
            rec = self.current()
            if not rec:
                return
            dlg = tk.Toplevel(self.root)
            dlg.title("Renovar licencia")
            dlg.configure(bg=CARD, padx=20, pady=18)
            dlg.transient(self.root)
            dlg.resizable(False, False)
            tk.Label(dlg, text=f"Renovar a {rec['cliente']}", font=self.f["section"], bg=CARD).pack(anchor="w")
            tk.Label(dlg, text="Elige el nuevo plan. La licencia anterior dejará de valer.", font=self.f["small"],
                     bg=CARD, fg=MUTED).pack(anchor="w", pady=(2, 10))
            picker = PlanPicker(dlg, self.f, default=rec["plan"] if rec["plan"] in PLANS else "anual")
            picker.pack(fill="x")
            row = tk.Frame(dlg, bg=CARD)
            row.pack(fill="x", pady=(16, 0))

            def accept():
                try:
                    new = issue(rec["cliente"], rec["codigo"], picker.get(), renovar=True)
                except LicenseError as e:
                    messagebox.showerror("No se pudo renovar", str(e), parent=dlg)
                    return
                dlg.destroy()
                self.display(new, copy_now=True)
                self.refresh(select=new["codigo"])

            ttk.Button(row, text="Renovar", style="Primary.TButton", command=accept).pack(side="right")
            ttk.Button(row, text="Cancelar", style="Ghost.TButton", command=dlg.destroy).pack(side="right", padx=(0, 8))
            dlg.grab_set()
            dlg.wait_visibility()

        def toggle_active(self):
            rec = self.current()
            if not rec:
                return
            try:
                if rec.get("estado") == "desactivada":
                    reactivate(rec["codigo"])
                    note = f"«{rec['cliente']}» reactivada."
                else:
                    if not messagebox.askyesno(
                            "Desactivar licencia",
                            f"¿Desactivar la licencia de {rec['cliente']}?\n\n" + self._publish_note()):
                        return
                    deactivate(rec["codigo"])
                    note = f"«{rec['cliente']}» desactivada."
            except LicenseError as e:
                messagebox.showerror("No se pudo cambiar", str(e))
                return
            self.refresh(select=rec["codigo"])
            self.token_info.config(text=f"{note} Publica revocados.json para que el servidor lo aplique.", fg=INK)

        def remove(self):
            rec = self.current()
            if not rec:
                return
            revocar = bool(rec.get("id")) and rec.get("estado") != "desactivada"
            text = f"¿Eliminar a {rec['cliente']} del registro?\n\n"
            if revocar:
                text += "Su licencia se desactivará también (si no, seguiría funcionando).\n\n" + self._publish_note() + "\n\n"
            text += "Esta acción no se puede deshacer."
            if not messagebox.askyesno("Eliminar cliente", text, icon="warning"):
                return
            try:
                delete(rec["codigo"], revocar=True)
            except LicenseError as e:
                messagebox.showerror("No se pudo eliminar", str(e))
                return
            if self.shown and self.shown.get("codigo") == rec["codigo"]:
                self.shown = None
                self._set_token_text("")
            self.selected = None
            self.refresh()
            self.token_info.config(text=f"«{rec['cliente']}» eliminado.", fg=INK)

        def _publish_note(self) -> str:
            url = load_config().get("revocation_url")
            if url:
                return f"Para que el servidor del cliente lo aplique, publica {REVOKED_FILE.name} en:\n{url}"
            return ("Aviso: para que el servidor del cliente aplique el cambio debes publicar revocados.json y configurar su "
                    "URL (botón «Desactivación…»). Hasta entonces solo queda marcado en tu registro.")

        # ------------------------------------------------------------ tabla
        def refresh(self, select: str | None = None):
            try:
                self.registry = load_registry()
            except LicenseError as e:
                messagebox.showerror("Registro", str(e))
                self.registry = _empty_registry()
            if select:
                self.selected = select
            counts = {k: 0 for k in STATUS_LABEL}
            for r in self.registry["clientes"]:
                counts[status_of(r)] += 1
            self.chip_vars["total"].set(str(len(self.registry["clientes"])))
            for k, v in counts.items():
                self.chip_vars[k].set(str(v))
            self.refresh_table()
            level, msg = key_status()
            bg, fg = TONES[level]
            self.key_bar.config(text=msg, bg=bg, fg=fg)

        def refresh_table(self):
            self.tree.delete(*self.tree.get_children())
            wanted = {"Activas": "activa", "Por vencer": "por_vencer", "Vencidas": "vencida", "Desactivadas": "desactivada"}.get(self.filter_var.get())
            query = self.search_var.get().strip().lower()
            rows = sorted(self.registry["clientes"], key=lambda r: (r.get("emitido") or "", r["cliente"].lower()), reverse=True)
            shown = 0
            for r in rows:
                st = status_of(r)
                if wanted and st != wanted:
                    continue
                plan = PLANS.get(r["plan"], (r["plan"].capitalize(),))[0]
                if query and query not in f"{r['cliente']} {r['codigo']} {plan}".lower():
                    continue
                label = STATUS_LABEL[st]
                left = days_left(r)
                if st == "por_vencer" and left is not None:
                    label = f"Vence en {left} d" if left else "Vence hoy"
                self.tree.insert("", "end", iid=r["codigo"], tags=(st,),
                                 values=(r["cliente"], plan, r["codigo"], pretty_date(r.get("vence")) if r.get("vence") else "No vence", label))
                shown += 1
            if shown == 0:
                msg = "Aún no hay clientes.\nGenera la primera licencia con el formulario de la izquierda." if not self.registry["clientes"] else "Ningún cliente coincide con la búsqueda."
                self.empty.config(text=msg)
                self.empty.place(relx=0.5, rely=0.45, anchor="center")
            else:
                self.empty.place_forget()
            if self.selected and self.tree.exists(self.selected):
                self.tree.selection_set(self.selected)
                self.tree.see(self.selected)
            else:
                self.selected = None
            self._update_actions()

        def _on_select(self, _e=None):
            sel = self.tree.selection()
            self.selected = sel[0] if sel else None
            self._update_actions()

        def _context_menu(self, event):
            row = self.tree.identify_row(event.y)
            if row:
                self.tree.selection_set(row)
                self.menu.tk_popup(event.x_root, event.y_root)

        def _update_actions(self):
            rec = self.current()
            on = ["!disabled"] if rec else ["disabled"]
            for b in (self.btn_show, self.btn_renew, self.btn_toggle, self.btn_delete):
                b.state(on)
            if not rec:
                self.detail.config(text="Selecciona un cliente para ver sus opciones.")
                self.btn_toggle.config(text="Desactivar")
                return
            self.btn_toggle.config(text="Reactivar" if rec.get("estado") == "desactivada" else "Desactivar")
            self.btn_toggle.state(["!disabled"] if rec.get("id") else ["disabled"])
            self.btn_show.state(["!disabled"] if rec.get("token") else ["disabled"])
            left = days_left(rec)
            when = "no vence" if left is None else (f"vence en {left} días" if left >= 0 else f"venció hace {-left} días")
            self.detail.config(text=f"{rec['cliente']} · emitida el {pretty_date(rec.get('emitido'))} · {when}"
                                    + ("" if rec.get("id") else " · licencia anterior (sin token guardado)"))

        # ------------------------------------------------------------ llaves y ayuda
        def sync_keys(self):
            if PRIVATE_FILE.exists() and not messagebox.askyesno(
                    "Sincronizar llave pública",
                    "Se escribirá tu llave pública en el proyecto (no se crean llaves nuevas).\n\n¿Continuar?"):
                return
            try:
                messagebox.showinfo("Llaves", create_keys())
            except (LicenseError, OSError) as e:
                messagebox.showerror("Llaves", str(e))
            self.refresh()

        def copy_public(self):
            try:
                key = public_b64()
            except LicenseError as e:
                messagebox.showerror("Llave pública", str(e))
                return
            self.root.clipboard_clear()
            self.root.clipboard_append(key)
            messagebox.showinfo("Llave pública", "Copiada. Puedes pegarla en la variable LICENSE_PUBLIC_KEY del servidor.")

        def show_orders(self):
            dlg = tk.Toplevel(self.root)
            dlg.title("Pedidos de compra")
            dlg.configure(bg=CARD, padx=20, pady=16)
            dlg.transient(self.root)
            dlg.geometry("900x560")
            tk.Label(dlg, text="Pedidos de compra", font=self.f["section"], bg=CARD).pack(anchor="w")
            tk.Label(dlg, text=("Los clientes piden su licencia desde su pantalla (WhatsApp o tarjeta). Elige un pedido y presiona "
                                "«Generar y entregar»: el token se crea con tu llave y llega solo a la pantalla del cliente."),
                     wraplength=840, justify="left", bg=CARD, fg=MUTED, font=self.f["small"]).pack(anchor="w", pady=(2, 8))
            cfg = load_config()
            conn = tk.Frame(dlg, bg=CARD)
            conn.pack(fill="x", pady=(0, 8))
            url_v = tk.StringVar(value=cfg.get("server_url", ""))
            key_v = tk.StringVar(value=cfg.get("admin_key", ""))
            tk.Label(conn, text="Servidor", bg=CARD, fg=MUTED, font=self.f["small"]).grid(row=0, column=0, sticky="w")
            ttk.Entry(conn, textvariable=url_v, width=46).grid(row=1, column=0, padx=(0, 8))
            tk.Label(conn, text="Llave de administrador", bg=CARD, fg=MUTED, font=self.f["small"]).grid(row=0, column=1, sticky="w")
            ttk.Entry(conn, textvariable=key_v, width=30, show="•").grid(row=1, column=1, padx=(0, 8))
            cols = ("estado", "plan", "monto", "nombre", "codigo", "fecha")
            tree = ttk.Treeview(dlg, columns=cols, show="headings", height=12)
            for c, t, w in (("estado", "Estado", 170), ("plan", "Plan / método", 150), ("monto", "Monto", 70),
                            ("nombre", "Nombre", 150), ("codigo", "Código de instalación", 170), ("fecha", "Fecha", 120)):
                tree.heading(c, text=t)
                tree.column(c, width=w, anchor="w")
            tree.pack(fill="both", expand=True)
            orders: dict[str, dict] = {}
            status_v = tk.StringVar(value="")
            tk.Label(dlg, textvariable=status_v, bg=CARD, fg=MUTED, font=self.f["small"], anchor="w").pack(fill="x", pady=(6, 0))

            def save_conn():
                c = load_config()
                c["server_url"] = url_v.get().strip().rstrip("/")
                c["admin_key"] = key_v.get().strip()
                save_config(c)

            def load():
                save_conn()
                try:
                    data = fetch_orders()
                except LicenseError as e:
                    status_v.set(str(e))
                    return
                orders.clear()
                tree.delete(*tree.get_children())
                for o in data:
                    orders[o["id"]] = o
                    tree.insert("", "end", iid=o["id"], values=(
                        ORDER_STATUS.get(o["status"], o["status"]), f"{o['plan']} · {o['method']}",
                        f"${o['amount']:g}", o.get("name") or "—", o["install_code"], (o.get("created") or "")[:16].replace("T", " ")))
                pend = sum(1 for o in data if o["status"] != "entregado")
                status_v.set(f"{len(data)} pedidos · {pend} por entregar")

            def deliver():
                sel = tree.selection()
                if not sel:
                    messagebox.showinfo("Pedidos", "Elige un pedido de la lista.", parent=dlg)
                    return
                o = orders[sel[0]]
                if o["status"] == "entregado":
                    messagebox.showinfo("Pedidos", "Ese pedido ya fue entregado.", parent=dlg)
                    return
                if o["method"] == "tarjeta" and o["status"] != "pagado":
                    messagebox.showwarning("Pedidos", "Ese pedido es con tarjeta y todavía no tiene pago confirmado.", parent=dlg)
                    return
                if o["method"] == "whatsapp" and not messagebox.askyesno(
                        "Confirmar", f"¿Ya cobraste el plan {o['plan']} (${o['amount']:g}) a este cliente?", parent=dlg):
                    return
                try:
                    rec = deliver_order(o)
                except LicenseError as e:
                    messagebox.showerror("Pedidos", str(e), parent=dlg)
                    return
                self.refresh(select=rec["codigo"])
                load()
                status_v.set(f"Entregado a {rec['cliente']}. Su pantalla se activará sola.")

            btns = tk.Frame(dlg, bg=CARD)
            btns.pack(fill="x", pady=(10, 0))
            ttk.Button(btns, text="Actualizar", style="Ghost.TButton", command=load).pack(side="left")
            ttk.Button(btns, text="Generar y entregar", style="Primary.TButton", command=deliver).pack(side="right")
            if cfg.get("server_url") and cfg.get("admin_key"):
                dlg.after(200, load)

        def show_help(self):
            dlg = tk.Toplevel(self.root)
            dlg.title("Cómo funciona desactivar")
            dlg.configure(bg=CARD, padx=22, pady=18)
            dlg.transient(self.root)
            tk.Label(dlg, text="Desactivar y eliminar licencias", font=self.f["section"], bg=CARD).pack(anchor="w")
            text = ("Una licencia es un token firmado que el sistema del cliente verifica solo, sin internet. Por eso, para poder "
                    "desactivarla a distancia, el servidor del cliente consulta una lista pública de licencias desactivadas.\n\n"
                    "1. Al desactivar o eliminar, esta herramienta actualiza el archivo revocados.json (solo contiene "
                    "identificadores, ningún nombre).\n"
                    "2. Publica ese archivo en una dirección web tuya (por ejemplo, un archivo en GitHub o tu hosting).\n"
                    "3. En el servidor del cliente define LICENSE_REVOCATION_URL con esa dirección.\n\n"
                    "El servidor revisa la lista cada 10 minutos. Si no puede consultarla, sigue funcionando con la última "
                    "lista conocida. Para reactivar, usa «Reactivar» y vuelve a publicar el archivo. Si no quieres "
                    "depender de esto, vende planes con vencimiento: caducan solos.")
            tk.Label(dlg, text=text, wraplength=520, justify="left", bg=CARD, fg=INK, font=self.f["base"]).pack(anchor="w", pady=(8, 12))
            tk.Label(dlg, text="Archivo para publicar:", bg=CARD, fg=MUTED, font=self.f["small"]).pack(anchor="w")
            tk.Label(dlg, text=str(REVOKED_FILE), bg=CARD, font=self.f["monosmall"], wraplength=520, justify="left").pack(anchor="w", pady=(0, 10))
            tk.Label(dlg, text="Dirección donde lo publicas (opcional, para tu recordatorio):", bg=CARD, fg=MUTED, font=self.f["small"]).pack(anchor="w")
            url = tk.StringVar(value=load_config().get("revocation_url", ""))
            ttk.Entry(dlg, textvariable=url, width=64).pack(fill="x", pady=(3, 10))
            row = tk.Frame(dlg, bg=CARD)
            row.pack(fill="x")

            def save():
                cfg = load_config()
                cfg["revocation_url"] = url.get().strip()
                save_config(cfg)
                dlg.destroy()

            def copy_env():
                self.root.clipboard_clear()
                self.root.clipboard_append(f"LICENSE_REVOCATION_URL={url.get().strip()}")

            def open_folder():
                HOME.mkdir(parents=True, exist_ok=True)
                try:
                    if sys.platform == "win32":
                        os.startfile(HOME)  # noqa: S606
                    else:
                        import subprocess
                        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(HOME)])
                except Exception:
                    pass

            ttk.Button(row, text="Guardar", style="Primary.TButton", command=save).pack(side="right")
            ttk.Button(row, text="Copiar variable del servidor", style="Ghost.TButton", command=copy_env).pack(side="right", padx=8)
            ttk.Button(row, text="Abrir carpeta", style="Ghost.TButton", command=open_folder).pack(side="left")

    return App


# ================================================================== línea de comandos

def _print_record(rec: dict) -> None:
    plan = PLANS.get(rec["plan"], (rec["plan"],))[0]
    print(f"  {rec['cliente']:<28} {plan:<11} {rec['codigo']}  vence: {pretty_date(rec.get('vence')):<10} "
          f"{STATUS_LABEL[status_of(rec)]}")


def main() -> None:
    if len(sys.argv) == 1:
        try:
            run_gui()
        except ModuleNotFoundError as e:
            if "tkinter" in str(e):
                sys.exit("Falta tkinter. En Linux: sudo apt install python3-tk. También puedes usar la línea de comandos (--help).")
            raise
        return
    parser = argparse.ArgumentParser(description="Licencias de MiPuesto (sin argumentos abre la ventana)")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("crear-llaves")
    sub.add_parser("estado")
    sub.add_parser("listar")
    t = sub.add_parser("token", help="genera (o renueva con --renovar) una licencia")
    t.add_argument("--cliente", required=True)
    t.add_argument("--codigo", required=True)
    group = t.add_mutually_exclusive_group()
    group.add_argument("--plan", choices=list(PLANS), default="anual")
    group.add_argument("--dias", type=int, help="duración personalizada en días")
    t.add_argument("--renovar", action="store_true", help="reemplaza la licencia existente de ese código")
    sv = sub.add_parser("servidor", help="guarda la dirección de tu servidor y tu llave de administrador")
    sv.add_argument("url")
    sv.add_argument("llave")
    sub.add_parser("pedidos", help="lista los pedidos de compra del servidor")
    en = sub.add_parser("entregar", help="genera y entrega la licencia de un pedido")
    en.add_argument("pedido")
    en.add_argument("--cliente")
    for name in ("desactivar", "reactivar", "eliminar"):
        sub.add_parser(name).add_argument("codigo")
    args = parser.parse_args()
    try:
        if args.cmd == "crear-llaves":
            print(create_keys())
        elif args.cmd == "estado":
            print(key_status()[1])
        elif args.cmd == "listar":
            clientes = load_registry()["clientes"]
            print("Clientes:" if clientes else "Todavía no tienes clientes.")
            for rec in sorted(clientes, key=lambda r: r.get("emitido") or "", reverse=True):
                _print_record(rec)
        elif args.cmd == "token":
            rec = issue(args.cliente, args.codigo, args.plan, args.dias, args.renovar)
            print(f"\nLicencia para {rec['cliente']} (plan {rec['plan']}, "
                  f"{'vence ' + pretty_date(rec['vence']) if rec['vence'] else 'no vence'}):\n\n{rec['token']}\n")
        elif args.cmd == "servidor":
            cfg = load_config()
            cfg.update(server_url=args.url.rstrip("/"), admin_key=args.llave)
            save_config(cfg)
            print("Guardado.")
        elif args.cmd == "pedidos":
            for o in fetch_orders():
                print(f"{o['id']}  {ORDER_STATUS.get(o['status'], o['status']):<24} {o['plan']:<11} ${o['amount']:<6g} "
                      f"{o['method']:<9} {o['install_code']}  {o.get('name') or ''}")
        elif args.cmd == "entregar":
            order = next((o for o in fetch_orders() if o["id"] == args.pedido), None)
            if not order:
                raise LicenseError("No existe ese pedido.")
            rec = deliver_order(order, args.cliente)
            print(f"Entregada a {rec['cliente']} (plan {rec['plan']}). Su pantalla se activará sola.")
        elif args.cmd == "desactivar":
            rec = deactivate(args.codigo)
            print(f"{rec['cliente']} desactivada. Publica {REVOKED_FILE} para que el servidor lo aplique.")
        elif args.cmd == "reactivar":
            rec = reactivate(args.codigo)
            print(f"{rec['cliente']} reactivada. Vuelve a publicar {REVOKED_FILE}.")
        else:
            rec = delete(args.codigo)
            print(f"{rec['cliente']} eliminada del registro.")
    except AlreadyExists as e:
        sys.exit(f"{e} Usa --renovar para reemplazarla.")
    except LicenseError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
