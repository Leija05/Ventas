"""Activación por token firmado (Ed25519), ligado al código de cada instalación.

Opcional: si el servidor define LICENSE_REVOCATION_URL (un JSON publicado por el vendedor con
{"revocadas": ["id1", ...]}), las licencias listadas ahí quedan desactivadas. Si la URL no responde se
usa la última lista conocida y el sistema sigue funcionando.
"""
import base64
import hashlib
import json
import os
import secrets
import time
from datetime import date
from urllib.request import Request, urlopen

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from pymongo import ReturnDocument

from ..core import public_key
from ..core.database import get_db
from ..core.tenant import require_tenant

PREFIX = "MP1"
CACHE_SECONDS = 60
_cache: dict = {}
REVOCATION_TTL = 600   # segundos entre consultas a la lista
REVOCATION_RETRY = 60  # si falla, reintentar después de este tiempo
_revoked = {"at": 0.0, "failed_at": 0.0, "ids": None}


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _document(refresh: bool = False) -> dict:
    """Licencia del negocio actual. No se escribe nada hasta que haya compra o activación."""
    tenant = require_tenant()
    hit = _cache.get(tenant)
    if refresh or not hit or time.time() - hit[0] > CACHE_SECONDS:
        doc = get_db().settings.find_one({"_id": f"license:{tenant}"}) or {}
        doc = {"install_code": tenant, "token": doc.get("token", ""), "suspended": bool(doc.get("suspended")),
               "customer": doc.get("customer", "")}
        _cache[tenant] = (time.time(), doc)
        hit = _cache[tenant]
    return hit[1]


def invalidate(tenant: str) -> None:
    _cache.pop(tenant, None)


def _public_key_b64() -> str:
    """La llave pública puede venir de la variable de entorno LICENSE_PUBLIC_KEY (útil en Render) o del archivo."""
    return (os.getenv("LICENSE_PUBLIC_KEY") or public_key.PUBLIC_KEY_B64 or "").strip()


def _revoked_ids() -> set:
    url = os.getenv("LICENSE_REVOCATION_URL", "").strip()
    if not url:
        return set()
    now = time.time()
    if _revoked["ids"] is not None and (now - _revoked["at"] < REVOCATION_TTL or now - _revoked["failed_at"] < REVOCATION_RETRY):
        return _revoked["ids"]
    try:
        with urlopen(Request(url, headers={"User-Agent": "MiPuesto-License"}), timeout=3) as res:
            payload = json.loads(res.read().decode("utf-8"))
        items = payload.get("revocadas", []) if isinstance(payload, dict) else payload
        ids = {str(item.get("id") if isinstance(item, dict) else item) for item in items}
        _revoked.update(at=now, ids=ids)
        get_db().settings.update_one({"_id": "license_revoked"}, {"$set": {"ids": sorted(ids)}}, upsert=True)
    except Exception:
        _revoked["failed_at"] = now
        if _revoked["ids"] is None:  # primera consulta fallida: usar la última lista guardada
            saved = get_db().settings.find_one({"_id": "license_revoked"}) or {}
            _revoked["ids"] = set(saved.get("ids", []))
    return _revoked["ids"]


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
        # Identificador de la licencia (tokens antiguos sin "id": se deriva de la firma)
        data["id"] = data.get("id") or hashlib.sha256(signature.encode()).hexdigest()[:12]
    except (ValueError, InvalidSignature):
        raise ValueError("El token de activación no es válido.")
    if data.get("codigo") != install_code:
        raise ValueError("Este token pertenece a otra instalación.")
    if data.get("vence") and date.fromisoformat(data["vence"]) < date.today():
        raise ValueError(f"La licencia venció el {data['vence']}. Pide tu renovación a tu proveedor.")
    if data["id"] in _revoked_ids():
        raise ValueError("Esta licencia fue desactivada. Contacta a tu proveedor.")
    return data


def get_status() -> dict:
    doc = _document()
    status = {"active": False, "install_code": doc["install_code"], "customer": None, "plan": None,
              "expires": None, "days_left": None, "message": "Falta activar el sistema."}
    if doc.get("suspended"):
        status["message"] = "Esta licencia fue desactivada. Contacta a tu proveedor."
    elif doc.get("token"):
        try:
            data = verify_token(doc["token"], doc["install_code"])
        except ValueError as error:
            status["message"] = str(error)
        else:
            days_left = (date.fromisoformat(data["vence"]) - date.today()).days if data.get("vence") else None
            status.update(active=True, customer=data.get("cliente"), plan=data.get("plan"),
                          expires=data.get("vence"), days_left=days_left, message="Sistema activado.")
    return status


def activate(token: str) -> dict:
    doc = _document(refresh=True)
    verify_token(token, doc["install_code"])
    get_db().settings.update_one({"_id": f"license:{doc['install_code']}"},
                                 {"$set": {"token": "".join(token.split()), "install_code": doc["install_code"]}}, upsert=True)
    _document(refresh=True)
    return get_status()
