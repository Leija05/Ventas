"""Activación por token firmado (Ed25519), ligado al código de cada instalación."""
import base64
import json
import os
import secrets
import time
from datetime import date

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from pymongo import ReturnDocument

from ..core import public_key
from ..core.database import get_db

PREFIX = "MP1"
CACHE_SECONDS = 60
_cache = {"at": 0.0, "doc": None}


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _document(refresh: bool = False) -> dict:
    if refresh or not _cache["doc"] or time.time() - _cache["at"] > CACHE_SECONDS:
        raw = secrets.token_hex(8).upper()
        code = "-".join(raw[i:i + 4] for i in range(0, 16, 4))
        _cache["doc"] = get_db().settings.find_one_and_update(
            {"_id": "license"},
            {"$setOnInsert": {"install_code": code, "token": ""}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        _cache["at"] = time.time()
    return _cache["doc"]


def _public_key_b64() -> str:
    """La llave pública puede venir de la variable de entorno LICENSE_PUBLIC_KEY (útil en Render) o del archivo."""
    return (os.getenv("LICENSE_PUBLIC_KEY") or public_key.PUBLIC_KEY_B64 or "").strip()


def verify_token(token: str, install_code: str) -> dict:
    """Devuelve los datos de la licencia o lanza ValueError con un mensaje para el usuario."""
    if not _public_key_b64():
        raise ValueError("Este servidor aún no está preparado para activarse (falta la llave pública de licencias). Avisa a tu proveedor.")
    try:
        prefix, body, signature = "".join(token.split()).split(".")
        if prefix != PREFIX:
            raise ValueError
        key = Ed25519PublicKey.from_public_bytes(base64.b64decode(_public_key_b64()))
        key.verify(_unb64(signature), f"{prefix}.{body}".encode())
        data = json.loads(_unb64(body))
    except (ValueError, InvalidSignature):
        raise ValueError("El token de activación no es válido.")
    if data.get("codigo") != install_code:
        raise ValueError("Este token pertenece a otra instalación.")
    if data.get("vence") and date.fromisoformat(data["vence"]) < date.today():
        raise ValueError(f"El token venció el {data['vence']}.")
    return data


def get_status() -> dict:
    doc = _document()
    status = {"active": False, "install_code": doc["install_code"], "customer": None,
              "expires": None, "message": "Falta activar el sistema."}
    if doc.get("token"):
        try:
            data = verify_token(doc["token"], doc["install_code"])
        except ValueError as error:
            status["message"] = str(error)
        else:
            status.update(active=True, customer=data.get("cliente"),
                          expires=data.get("vence"), message="Sistema activado.")
    return status


def activate(token: str) -> dict:
    doc = _document(refresh=True)
    verify_token(token, doc["install_code"])
    get_db().settings.update_one({"_id": "license"}, {"$set": {"token": "".join(token.split())}})
    _document(refresh=True)
    return get_status()
