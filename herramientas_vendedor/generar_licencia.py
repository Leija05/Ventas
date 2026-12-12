#!/usr/bin/env python3
"""
HERRAMIENTA SOLO PARA EL VENDEDOR. No entregues esta carpeta a tus clientes.

  Interfaz gráfica:  python generar_licencia.py          (sin argumentos)

  O por línea de comandos:
  1) Una sola vez:   python generar_licencia.py crear-llaves
  2) Por cada venta: python generar_licencia.py token --cliente "Burritos Don Pepe" --codigo XXXX-XXXX-XXXX-XXXX
                     (agrega --dias 30 para una licencia que vence; sin --dias es permanente)
  3) Revisar llaves: python generar_licencia.py estado

La llave privada se guarda en tu carpeta de usuario (~/.mipuesto_vendedor), fuera del proyecto.
Haz una copia de seguridad: si la pierdes no podrás generar más tokens para lo ya vendido.
Requiere: pip install cryptography

IMPORTANTE: el servidor del cliente debe tener la llave pública que corresponde a tu llave privada,
si no, rechazará los tokens. La llave pública va en admmoney-backend/app/core/public_key.py
(redesplegando el backend) o en la variable de entorno LICENSE_PUBLIC_KEY del servidor.
"""
import argparse
import base64
import json
import os
import re
import sys
from datetime import date, timedelta
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

HOME = Path(os.environ.get("MIPUESTO_VENDEDOR_DIR", Path.home() / ".mipuesto_vendedor"))
PRIVATE_FILE = HOME / "llave_privada.pem"
PUBLIC_COPY = HOME / "llave_publica.txt"
PUBLIC_MODULE = Path(__file__).resolve().parent.parent / "admmoney-backend" / "app" / "core" / "public_key.py"


class LicenseError(Exception):
    """Error que se muestra al vendedor (en consola o en la ventana)."""


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


# ----------------------------------------------------------------- llaves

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
    """Devuelve (nivel, mensaje). Niveles: ok, warn, error."""
    if not PRIVATE_FILE.exists():
        return "error", "Sin llaves: presiona «Crear llaves» antes de generar licencias."
    mine, project = public_b64(), project_public_b64()
    if project is None:
        return "warn", ("No encuentro el proyecto junto a esta herramienta. Copia tu llave pública "
                        "al servidor (botón «Copiar llave pública»).")
    if project == "":
        return "warn", "La llave pública del proyecto está vacía: presiona «Sincronizar llave pública» y redespliega el backend."
    if project != mine:
        return "warn", "La llave pública del proyecto NO coincide con tu llave privada: presiona «Sincronizar llave pública» y redespliega."
    return "ok", "Llaves correctas. Recuerda: el servidor del cliente debe tener este mismo proyecto desplegado."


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
                "SIGUIENTE PASO: sube/redespliega el backend con ese archivo. Si no, el sistema del "
                "cliente dirá que no está preparado para activarse.")
    return (f"{msg}\n\nNo encontré el proyecto junto a esta herramienta, así que guardé tu llave pública en:\n"
            f"{PUBLIC_COPY}\n\nPégala en admmoney-backend/app/core/public_key.py (PUBLIC_KEY_B64) o en la "
            "variable de entorno LICENSE_PUBLIC_KEY del servidor.")


# ----------------------------------------------------------------- tokens

def normalize_code(codigo: str) -> str:
    codigo = codigo.strip().upper()
    if not re.fullmatch(r"[0-9A-F]{4}(-[0-9A-F]{4}){3}", codigo):
        raise LicenseError("El código de instalación debe verse así: 1A2B-3C4D-5E6F-7A8B")
    return codigo


def build_token(cliente: str, codigo: str, dias: int | None) -> tuple[str, dict]:
    cliente = cliente.strip()
    if not cliente:
        raise LicenseError("Escribe el nombre del cliente.")
    codigo = normalize_code(codigo)
    if dias is not None and dias < 1:
        raise LicenseError("Los días deben ser 1 o más.")
    data = {"cliente": cliente, "codigo": codigo, "emitido": date.today().isoformat(),
            "vence": (date.today() + timedelta(days=dias)).isoformat() if dias else None}
    message = "MP1." + b64(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode())
    token = f"{message}.{b64(load_private().sign(message.encode()))}"
    HOME.mkdir(parents=True, exist_ok=True)
    with (HOME / "ventas.csv").open("a", encoding="utf-8") as log:
        log.write(f'{data["emitido"]},"{cliente}",{codigo},{data["vence"] or "permanente"}\n')
    return token, data


def read_history() -> list[list[str]]:
    """Filas [fecha, cliente, código, vence], la más reciente primero."""
    import csv
    path = HOME / "ventas.csv"
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as f:
        return [row for row in csv.reader(f) if len(row) >= 4][::-1]


# ----------------------------------------------------------------- ventana

def run_gui() -> None:
    import tkinter as tk
    from tkinter import messagebox, ttk

    BG, CARD, INK, MUTED = "#F4F5F7", "#FFFFFF", "#111827", "#6B7280"
    ACCENT, ACCENT_DK = "#EA580C", "#C2410C"
    LEVELS = {"ok": ("#DCFCE7", "#166534"), "warn": ("#FEF3C7", "#92400E"), "error": ("#FEE2E2", "#991B1B")}

    root = tk.Tk()
    root.title("MiPuesto — Generador de licencias")
    root.configure(bg=BG)
    root.minsize(720, 700)

    style = ttk.Style(root)
    if "clam" in style.theme_names():
        style.theme_use("clam")
    base = ("Segoe UI", 10)
    style.configure(".", font=base, background=BG, foreground=INK)
    style.configure("Card.TFrame", background=CARD)
    style.configure("TLabel", background=BG)
    style.configure("Card.TLabel", background=CARD, foreground=INK)
    style.configure("Muted.TLabel", background=CARD, foreground=MUTED, font=("Segoe UI", 9))
    style.configure("Title.TLabel", background=ACCENT, foreground="white", font=("Segoe UI", 16, "bold"))
    style.configure("Sub.TLabel", background=ACCENT, foreground="#FFEDD5", font=("Segoe UI", 9))
    style.configure("Section.TLabel", background=CARD, foreground=INK, font=("Segoe UI", 11, "bold"))
    style.configure("TEntry", padding=6, fieldbackground="white")
    style.configure("TCheckbutton", background=CARD)
    style.configure("Card.TCheckbutton", background=CARD)
    style.configure("Primary.TButton", background=ACCENT, foreground="white", font=("Segoe UI", 11, "bold"), padding=(18, 9), borderwidth=0)
    style.map("Primary.TButton", background=[("active", ACCENT_DK), ("disabled", "#FDBA74")])
    style.configure("Ghost.TButton", background="#E5E7EB", foreground=INK, padding=(12, 7), borderwidth=0)
    style.map("Ghost.TButton", background=[("active", "#D1D5DB")])
    style.configure("Treeview", rowheight=26, background="white", fieldbackground="white", borderwidth=0)
    style.configure("Treeview.Heading", font=("Segoe UI", 9, "bold"), background="#F3F4F6", relief="flat")

    # Encabezado
    head = tk.Frame(root, bg=ACCENT)
    head.pack(fill="x")
    ttk.Label(head, text="MiPuesto · Licencias", style="Title.TLabel").pack(anchor="w", padx=22, pady=(16, 0))
    ttk.Label(head, text="Genera el token de activación para cada cliente", style="Sub.TLabel").pack(anchor="w", padx=22, pady=(0, 14))

    body = tk.Frame(root, bg=BG)
    body.pack(fill="both", expand=True, padx=18, pady=14)

    # Estado de llaves
    key_bar = tk.Label(body, anchor="w", justify="left", wraplength=660, padx=12, pady=8, font=("Segoe UI", 9, "bold"))
    key_bar.pack(fill="x", pady=(0, 12))

    # Tarjeta: datos del cliente
    card = ttk.Frame(body, style="Card.TFrame", padding=18)
    card.pack(fill="x")
    card.columnconfigure(1, weight=1)
    cliente, codigo, dias = tk.StringVar(), tk.StringVar(), tk.StringVar(value="30")
    permanente = tk.BooleanVar(value=True)

    ttk.Label(card, text="Activar a un cliente", style="Section.TLabel").grid(row=0, column=0, columnspan=3, sticky="w", pady=(0, 12))
    ttk.Label(card, text="Cliente", style="Card.TLabel").grid(row=1, column=0, sticky="w", pady=6, padx=(0, 14))
    cliente_entry = ttk.Entry(card, textvariable=cliente, font=("Segoe UI", 11))
    cliente_entry.grid(row=1, column=1, columnspan=2, sticky="ew")

    ttk.Label(card, text="Código de instalación", style="Card.TLabel").grid(row=2, column=0, sticky="w", pady=6, padx=(0, 14))
    ttk.Entry(card, textvariable=codigo, font=("Consolas", 12, "bold")).grid(row=2, column=1, sticky="ew")

    def paste():
        try:
            codigo.set(root.clipboard_get().strip().upper())
        except tk.TclError:
            pass

    ttk.Button(card, text="Pegar", style="Ghost.TButton", command=paste).grid(row=2, column=2, padx=(8, 0))
    ttk.Label(card, text="Es el código que le aparece al cliente en la pantalla «Activa tu sistema».", style="Muted.TLabel").grid(row=3, column=1, columnspan=2, sticky="w")

    ttk.Label(card, text="Duración", style="Card.TLabel").grid(row=4, column=0, sticky="w", pady=(12, 6), padx=(0, 14))
    dur = ttk.Frame(card, style="Card.TFrame")
    dur.grid(row=4, column=1, columnspan=2, sticky="w", pady=(12, 6))
    days_spin = ttk.Spinbox(dur, from_=1, to=3650, width=6, textvariable=dias, state="disabled")

    def toggle():
        days_spin.config(state="disabled" if permanente.get() else "normal")

    ttk.Checkbutton(dur, text="Permanente", variable=permanente, command=toggle, style="Card.TCheckbutton").pack(side="left")
    ttk.Label(dur, text="   o vence en", style="Card.TLabel").pack(side="left")
    days_spin.pack(side="left", padx=6)
    ttk.Label(dur, text="días", style="Card.TLabel").pack(side="left")

    actions = ttk.Frame(card, style="Card.TFrame")
    actions.grid(row=5, column=0, columnspan=3, sticky="w", pady=(14, 0))
    gen_btn = ttk.Button(actions, text="Generar licencia", style="Primary.TButton")
    gen_btn.pack(side="left")

    # Tarjeta: resultado
    result = ttk.Frame(body, style="Card.TFrame", padding=18)
    result.pack(fill="x", pady=(12, 0))
    result.columnconfigure(0, weight=1)
    ttk.Label(result, text="Token de activación", style="Section.TLabel").grid(row=0, column=0, sticky="w")
    out = tk.Text(result, height=5, wrap="char", font=("Consolas", 10), relief="flat", bg="#F9FAFB",
                  highlightthickness=1, highlightbackground="#E5E7EB", padx=8, pady=8)
    out.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(8, 8))
    out.configure(state="disabled")
    status = tk.StringVar(value="Aún no has generado ninguna licencia.")
    ttk.Label(result, textvariable=status, style="Muted.TLabel", wraplength=520).grid(row=2, column=0, sticky="w")
    copy_btn = ttk.Button(result, text="Copiar token", style="Ghost.TButton")
    copy_btn.grid(row=2, column=1, sticky="e")

    # Historial
    hist_card = ttk.Frame(body, style="Card.TFrame", padding=18)
    hist_card.pack(fill="both", expand=True, pady=(12, 0))
    ttk.Label(hist_card, text="Historial", style="Section.TLabel").pack(anchor="w", pady=(0, 8))
    cols = ("fecha", "cliente", "codigo", "vence")
    tree = ttk.Treeview(hist_card, columns=cols, show="headings", height=5)
    for col, title, width in (("fecha", "Fecha", 90), ("cliente", "Cliente", 200), ("codigo", "Código", 170), ("vence", "Vence", 100)):
        tree.heading(col, text=title)
        tree.column(col, width=width, anchor="w")
    tree.pack(fill="both", expand=True)

    # Pie: herramientas de llaves
    foot = tk.Frame(body, bg=BG)
    foot.pack(fill="x", pady=(12, 0))

    def refresh_keys():
        level, msg = key_status()
        bg, fg = LEVELS[level]
        key_bar.config(text=msg, bg=bg, fg=fg)

    def refresh_history():
        tree.delete(*tree.get_children())
        for row in read_history():
            tree.insert("", "end", values=row[:4])

    def set_token(text: str):
        out.configure(state="normal")
        out.delete("1.0", "end")
        out.insert("1.0", text)
        out.configure(state="disabled")

    def clip(text: str):
        root.clipboard_clear()
        root.clipboard_append(text)

    def generate(_event=None):
        try:
            n = None if permanente.get() else int(dias.get())
        except ValueError:
            messagebox.showerror("Días no válidos", "Escribe un número entero de días.")
            return
        try:
            token, data = build_token(cliente.get(), codigo.get(), n)
        except LicenseError as e:
            messagebox.showerror("No se pudo generar", str(e))
            return
        set_token(token)
        clip(token)
        vigencia = f"vence el {data['vence']}" if data["vence"] else "permanente"
        status.set(f"Licencia de «{data['cliente']}» ({vigencia}). Ya está copiada: pégala en WhatsApp o correo.")
        refresh_history()
        refresh_keys()

    def copy_token():
        out.configure(state="normal")
        token = out.get("1.0", "end").strip()
        out.configure(state="disabled")
        if token:
            clip(token)
            status.set("Token copiado al portapapeles.")

    def sync_keys():
        if PRIVATE_FILE.exists() and not messagebox.askyesno(
                "Sincronizar llave pública",
                "Se escribirá tu llave pública en el proyecto (no se crean llaves nuevas).\n\n¿Continuar?"):
            return
        try:
            messagebox.showinfo("Llaves", create_keys())
        except (LicenseError, OSError) as e:
            messagebox.showerror("Llaves", str(e))
        refresh_keys()

    def copy_public():
        try:
            clip(public_b64())
        except LicenseError as e:
            messagebox.showerror("Llave pública", str(e))
            return
        messagebox.showinfo("Llave pública", "Copiada. Puedes pegarla en la variable de entorno LICENSE_PUBLIC_KEY del servidor.")

    gen_btn.config(command=generate)
    copy_btn.config(command=copy_token)
    ttk.Button(foot, text="Crear / sincronizar llave pública", style="Ghost.TButton", command=sync_keys).pack(side="left")
    ttk.Button(foot, text="Copiar llave pública", style="Ghost.TButton", command=copy_public).pack(side="left", padx=8)

    refresh_keys()
    refresh_history()
    cliente_entry.focus()
    root.bind("<Return>", generate)
    root.mainloop()


def main() -> None:
    if len(sys.argv) == 1:
        try:
            run_gui()
        except ModuleNotFoundError as e:
            if "tkinter" in str(e):
                sys.exit("Falta tkinter. En Linux: sudo apt install python3-tk. También puedes usar la línea de comandos (--help).")
            raise
        return
    parser = argparse.ArgumentParser(description="Licencias de MiPuesto (sin argumentos abre la interfaz)")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("crear-llaves")
    sub.add_parser("estado")
    t = sub.add_parser("token")
    t.add_argument("--cliente", required=True)
    t.add_argument("--codigo", required=True)
    t.add_argument("--dias", type=int)
    args = parser.parse_args()
    try:
        if args.cmd == "crear-llaves":
            print(create_keys())
        elif args.cmd == "estado":
            print(key_status()[1])
        else:
            token, data = build_token(args.cliente, args.codigo, args.dias)
            print(f"\nToken para {data['cliente']} ({'vence ' + data['vence'] if data['vence'] else 'permanente'}):\n\n{token}\n")
    except LicenseError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
