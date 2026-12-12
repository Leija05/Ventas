#!/usr/bin/env python3
"""
HERRAMIENTA SOLO PARA EL VENDEDOR. No entregues esta carpeta a tus clientes.

  Interfaz gráfica:  python generar_licencia.py          (sin argumentos)

  O por línea de comandos:
  1) Una sola vez:   python generar_licencia.py crear-llaves
  2) Por cada venta: python generar_licencia.py token --cliente "Burritos Don Pepe" --codigo XXXX-XXXX-XXXX-XXXX
                     (agrega --dias 30 para una licencia que vence; sin --dias es permanente)

La llave privada se guarda en tu carpeta de usuario (~/.mipuesto_vendedor), fuera del proyecto.
Haz una copia de seguridad: si la pierdes no podrás generar más tokens para lo ya vendido.
Requiere: pip install cryptography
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
PUBLIC_MODULE = Path(__file__).resolve().parent.parent / "admmoney-backend" / "app" / "core" / "public_key.py"


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


class LicenseError(Exception):
    """Error que se muestra al vendedor (en consola o en la ventana)."""


def load_private() -> Ed25519PrivateKey:
    if not PRIVATE_FILE.exists():
        raise LicenseError(f"Todavía no tienes llaves. Crea las llaves primero (se guardan en {PRIVATE_FILE}).")
    return serialization.load_pem_private_key(PRIVATE_FILE.read_bytes(), password=None)


def create_keys() -> str:
    if PRIVATE_FILE.exists():
        key = load_private()
        msg = f"Ya tenías llave privada en {PRIVATE_FILE}; se reutilizó."
    else:
        key = Ed25519PrivateKey.generate()
        HOME.mkdir(parents=True, exist_ok=True)
        PRIVATE_FILE.write_bytes(key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        os.chmod(PRIVATE_FILE, 0o600)
        msg = f"Llave privada creada en {PRIVATE_FILE}  (NO la compartas y respáldala)"
    public = base64.b64encode(key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw)).decode()
    text = PUBLIC_MODULE.read_text(encoding="utf-8")
    PUBLIC_MODULE.write_text(
        re.sub(r'PUBLIC_KEY_B64 = ".*"', f'PUBLIC_KEY_B64 = "{public}"', text), encoding="utf-8")
    return f"{msg}\nLlave pública escrita en {PUBLIC_MODULE}.\nSube ese cambio a tu servidor antes de entregar el sistema."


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


def read_history() -> list[str]:
    path = HOME / "ventas.csv"
    return path.read_text(encoding="utf-8").splitlines()[::-1] if path.exists() else []


def run_gui() -> None:
    import tkinter as tk
    from tkinter import messagebox, ttk

    root = tk.Tk()
    root.title("MiPuesto — Generador de licencias")
    root.minsize(640, 560)
    frm = ttk.Frame(root, padding=16)
    frm.pack(fill="both", expand=True)
    frm.columnconfigure(1, weight=1)

    cliente, codigo, dias = tk.StringVar(), tk.StringVar(), tk.StringVar(value="30")
    permanente = tk.BooleanVar(value=True)
    status = tk.StringVar()

    ttk.Label(frm, text="Activar a un cliente", font=("TkDefaultFont", 14, "bold")).grid(row=0, column=0, columnspan=3, sticky="w", pady=(0, 10))
    ttk.Label(frm, text="Nombre del cliente").grid(row=1, column=0, sticky="w", pady=4)
    ttk.Entry(frm, textvariable=cliente).grid(row=1, column=1, columnspan=2, sticky="ew", pady=4)
    ttk.Label(frm, text="Código de instalación").grid(row=2, column=0, sticky="w", pady=4)
    code_entry = ttk.Entry(frm, textvariable=codigo, font=("TkFixedFont", 12))
    code_entry.grid(row=2, column=1, sticky="ew", pady=4)
    ttk.Button(frm, text="Pegar", width=8, command=lambda: codigo.set(root.clipboard_get().strip()) if _has_clip(root) else None).grid(row=2, column=2, padx=(6, 0))
    ttk.Label(frm, text="Duración").grid(row=3, column=0, sticky="w", pady=4)
    dur = ttk.Frame(frm)
    dur.grid(row=3, column=1, columnspan=2, sticky="w")
    days_entry = ttk.Spinbox(dur, from_=1, to=3650, width=6, textvariable=dias, state="disabled")

    def toggle():
        days_entry.config(state="disabled" if permanente.get() else "normal")

    ttk.Checkbutton(dur, text="Permanente", variable=permanente, command=toggle).pack(side="left")
    ttk.Label(dur, text="   o vence en").pack(side="left")
    days_entry.pack(side="left", padx=4)
    ttk.Label(dur, text="días").pack(side="left")

    ttk.Label(frm, text="Token de activación").grid(row=5, column=0, columnspan=3, sticky="w", pady=(14, 2))
    out = tk.Text(frm, height=6, wrap="char", font=("TkFixedFont", 10))
    out.grid(row=6, column=0, columnspan=3, sticky="nsew")
    frm.rowconfigure(6, weight=1)

    ttk.Label(frm, textvariable=status, wraplength=600).grid(row=8, column=0, columnspan=3, sticky="w", pady=6)

    ttk.Label(frm, text="Historial (más reciente primero)").grid(row=9, column=0, columnspan=3, sticky="w")
    hist = tk.Listbox(frm, height=6, font=("TkFixedFont", 9))
    hist.grid(row=10, column=0, columnspan=3, sticky="nsew")
    frm.rowconfigure(10, weight=1)

    def refresh_history():
        hist.delete(0, "end")
        for line in read_history():
            hist.insert("end", line)

    def generate():
        try:
            n = None if permanente.get() else int(dias.get() or 0)
            token, data = build_token(cliente.get(), codigo.get(), n)
        except ValueError:
            messagebox.showerror("Días no válidos", "Escribe un número de días.")
            return
        except LicenseError as e:
            messagebox.showerror("No se pudo generar", str(e))
            return
        out.delete("1.0", "end")
        out.insert("1.0", token)
        root.clipboard_clear()
        root.clipboard_append(token)
        status.set(f"Listo para {data['cliente']} ({'vence ' + data['vence'] if data['vence'] else 'permanente'}). El token ya está copiado: envíaselo al cliente.")
        refresh_history()

    def copy():
        token = out.get("1.0", "end").strip()
        if token:
            root.clipboard_clear()
            root.clipboard_append(token)
            status.set("Token copiado.")

    def keys():
        if PRIVATE_FILE.exists() and not messagebox.askyesno("Llaves", "Ya tienes llaves. ¿Reutilizarlas y reescribir la llave pública en el proyecto?"):
            return
        try:
            messagebox.showinfo("Llaves", create_keys())
        except LicenseError as e:
            messagebox.showerror("Llaves", str(e))

    btns = ttk.Frame(frm)
    btns.grid(row=7, column=0, columnspan=3, sticky="w", pady=8)
    ttk.Button(btns, text="Generar licencia", command=generate).pack(side="left")
    ttk.Button(btns, text="Copiar token", command=copy).pack(side="left", padx=6)
    ttk.Button(btns, text="Crear llaves (solo la primera vez)", command=keys).pack(side="left")

    if not PRIVATE_FILE.exists():
        status.set("Aún no tienes llaves: presiona «Crear llaves» antes de generar tu primera licencia.")
    refresh_history()
    code_entry.focus()
    root.bind("<Return>", lambda _e: generate())
    root.mainloop()


def _has_clip(root) -> bool:
    try:
        root.clipboard_get()
        return True
    except Exception:
        return False


def main() -> None:
    if len(sys.argv) == 1:
        try:
            run_gui()
        except ModuleNotFoundError:
            sys.exit("Falta tkinter. En Linux: sudo apt install python3-tk. También puedes usar la línea de comandos (--help).")
        return
    parser = argparse.ArgumentParser(description="Licencias de MiPuesto (sin argumentos abre la interfaz)")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("crear-llaves")
    t = sub.add_parser("token")
    t.add_argument("--cliente", required=True)
    t.add_argument("--codigo", required=True)
    t.add_argument("--dias", type=int)
    args = parser.parse_args()
    try:
        if args.cmd == "crear-llaves":
            print(create_keys())
        else:
            token, data = build_token(args.cliente, args.codigo, args.dias)
            print(f"\nToken para {data['cliente']} ({'vence ' + data['vence'] if data['vence'] else 'permanente'}):\n\n{token}\n")
    except LicenseError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
