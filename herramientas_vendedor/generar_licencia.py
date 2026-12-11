#!/usr/bin/env python3
"""
HERRAMIENTA SOLO PARA EL VENDEDOR. No entregues esta carpeta a tus clientes.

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


def load_private() -> Ed25519PrivateKey:
    if not PRIVATE_FILE.exists():
        sys.exit(f"No existe {PRIVATE_FILE}. Ejecuta primero: python generar_licencia.py crear-llaves")
    return serialization.load_pem_private_key(PRIVATE_FILE.read_bytes(), password=None)


def create_keys() -> None:
    if PRIVATE_FILE.exists():
        key = load_private()
        print(f"Ya tienes llave privada en {PRIVATE_FILE}; se reutiliza.")
    else:
        key = Ed25519PrivateKey.generate()
        HOME.mkdir(parents=True, exist_ok=True)
        PRIVATE_FILE.write_bytes(key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        os.chmod(PRIVATE_FILE, 0o600)
        print(f"Llave privada creada en {PRIVATE_FILE}  (NO la compartas y respáldala)")
    public = base64.b64encode(key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw)).decode()
    text = PUBLIC_MODULE.read_text(encoding="utf-8")
    PUBLIC_MODULE.write_text(
        re.sub(r'PUBLIC_KEY_B64 = ".*"', f'PUBLIC_KEY_B64 = "{public}"', text), encoding="utf-8")
    print(f"Llave pública escrita en {PUBLIC_MODULE}. Sube ese cambio a tu servidor.")


def create_token(cliente: str, codigo: str, dias: int | None) -> None:
    codigo = codigo.strip().upper()
    if not re.fullmatch(r"[0-9A-F]{4}(-[0-9A-F]{4}){3}", codigo):
        sys.exit("El código de instalación debe verse así: 1A2B-3C4D-5E6F-7A8B")
    if dias is not None and dias < 1:
        sys.exit("--dias debe ser 1 o más.")
    data = {"cliente": cliente, "codigo": codigo, "emitido": date.today().isoformat(),
            "vence": (date.today() + timedelta(days=dias)).isoformat() if dias else None}
    message = "MP1." + b64(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode())
    token = f"{message}.{b64(load_private().sign(message.encode()))}"
    with (HOME / "ventas.csv").open("a", encoding="utf-8") as log:
        log.write(f'{data["emitido"]},"{cliente}",{codigo},{data["vence"] or "permanente"}\n')
    print(f"\nToken para {cliente} ({'vence ' + data['vence'] if data['vence'] else 'permanente'}):\n\n{token}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Licencias de MiPuesto")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("crear-llaves")
    t = sub.add_parser("token")
    t.add_argument("--cliente", required=True)
    t.add_argument("--codigo", required=True)
    t.add_argument("--dias", type=int)
    args = parser.parse_args()
    if args.cmd == "crear-llaves":
        create_keys()
    else:
        create_token(args.cliente, args.codigo, args.dias)


if __name__ == "__main__":
    main()
