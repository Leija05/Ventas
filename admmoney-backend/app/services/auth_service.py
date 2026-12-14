"""Autenticación JWT (HS256), hash de contraseñas/PIN con scrypt y control de roles."""
import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, List, Optional

from fastapi import Depends, HTTPException, Request

from ..core.config import ACCESS_TOKEN_EXPIRE_HOURS, AUTH_SECRET
from ..core.database import get_db, get_next_sequence
from ..core.time_utils import now_iso

VALID_ROLES = {"admin", "cashier", "kitchen"}


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _b64u_decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _get_signing_secret() -> bytes:
    if AUTH_SECRET:
        return AUTH_SECRET.encode("utf-8")
    db = get_db()
    doc = db.settings.find_one({"_id": "auth_secret"})
    if doc and doc.get("secret"):
        return str(doc["secret"]).encode("utf-8")
    generated = secrets.token_urlsafe(48)
    db.settings.update_one(
        {"_id": "auth_secret"},
        {"$setOnInsert": {"secret": generated}},
        upsert=True,
    )
    saved = db.settings.find_one({"_id": "auth_secret"})
    return str(saved["secret"]).encode("utf-8")


def hash_secret(plain: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(plain.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${_b64u_encode(salt)}${_b64u_encode(digest)}"


def verify_secret(plain: str, stored_hash: str) -> bool:
    try:
        scheme, salt_b64, digest_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = _b64u_decode(salt_b64)
        expected = _b64u_decode(digest_b64)
        actual = hashlib.scrypt(plain.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(user: Dict[str, Any]) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user["id"]),
        "username": user["username"],
        "role": user["role"],
        "name": user.get("full_name", user["username"]),
        "iat": now,
        "exp": now + (ACCESS_TOKEN_EXPIRE_HOURS * 3600),
    }
    signing_input = f"{_b64u_encode(json.dumps(header, separators=(',', ':')).encode())}.{_b64u_encode(json.dumps(payload, separators=(',', ':')).encode())}"
    sig = hmac.new(_get_signing_secret(), signing_input.encode("ascii"), hashlib.sha256).digest()
    return f"{signing_input}.{_b64u_encode(sig)}"


def decode_access_token(token: str) -> Dict[str, Any]:
    try:
        header_b64, payload_b64, sig_b64 = token.strip().split(".", 2)
        signing_input = f"{header_b64}.{payload_b64}"
        expected_sig = hmac.new(_get_signing_secret(), signing_input.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64u_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Firma inválida")
        payload = json.loads(_b64u_decode(payload_b64))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Sesión expirada")
        return payload
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada. Inicia sesión nuevamente.") from exc


def sanitize_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": user["id"],
        "username": user["username"],
        "full_name": user.get("full_name", user["username"]),
        "role": user.get("role", "cashier"),
        "is_active": bool(user.get("is_active", True)),
        "has_pin": bool(user.get("pin_hash")),
        "created_at": user.get("created_at", ""),
    }


def is_initialized() -> bool:
    return get_db().users.count_documents({"is_active": True}) > 0


def setup_initial_admin(username: str, password: str, full_name: str, pin: Optional[str] = None) -> Dict[str, Any]:
    db = get_db()
    if db.users.count_documents({}) > 0:
        raise HTTPException(status_code=409, detail="El sistema ya tiene una cuenta administradora configurada.")
    clean_user = username.strip().lower()
    if len(clean_user) < 3:
        raise HTTPException(status_code=400, detail="El usuario debe tener al menos 3 caracteres.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")
    user_id = get_next_sequence("users")
    doc = {
        "id": user_id,
        "username": clean_user,
        "full_name": full_name.strip() or clean_user,
        "role": "admin",
        "password_hash": hash_secret(password),
        "pin_hash": hash_secret(pin.strip()) if pin and pin.strip() else "",
        "is_active": True,
        "created_at": now_iso(),
    }
    db.users.insert_one(doc)
    return sanitize_user(doc)


def authenticate_user(username: str, password: str) -> Dict[str, Any]:
    db = get_db()
    user = db.users.find_one({"username": username.strip().lower(), "is_active": True})
    if not user or not verify_secret(password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos.")
    return sanitize_user(user)


def authenticate_pin(pin: str) -> Dict[str, Any]:
    clean_pin = pin.strip()
    if len(clean_pin) < 4:
        raise HTTPException(status_code=400, detail="Ingresa un PIN válido de al menos 4 dígitos.")
    db = get_db()
    for user in db.users.find({"is_active": True}):
        if user.get("pin_hash") and verify_secret(clean_pin, user["pin_hash"]):
            return sanitize_user(user)
    raise HTTPException(status_code=401, detail="PIN incorrecto o usuario desactivado.")


def list_users() -> List[Dict[str, Any]]:
    return [sanitize_user(u) for u in get_db().users.find({}).sort("id", 1)]


def create_user(username: str, password: str, full_name: str, role: str, pin: Optional[str] = None) -> Dict[str, Any]:
    if role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="Rol inválido. Usa admin, cashier o kitchen.")
    clean_user = username.strip().lower()
    if len(clean_user) < 3:
        raise HTTPException(status_code=400, detail="El usuario debe tener al menos 3 caracteres.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")
    db = get_db()
    if db.users.find_one({"username": clean_user}):
        raise HTTPException(status_code=409, detail="Ese nombre de usuario ya existe.")
    user_id = get_next_sequence("users")
    doc = {
        "id": user_id,
        "username": clean_user,
        "full_name": full_name.strip() or clean_user,
        "role": role,
        "password_hash": hash_secret(password),
        "pin_hash": hash_secret(pin.strip()) if pin and pin.strip() else "",
        "is_active": True,
        "created_at": now_iso(),
    }
    db.users.insert_one(doc)
    return sanitize_user(doc)


def update_user(user_id: int, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    db = get_db()
    existing = db.users.find_one({"id": user_id})
    if not existing:
        return None
    set_fields: Dict[str, Any] = {}
    if updates.get("full_name") is not None:
        set_fields["full_name"] = updates["full_name"].strip()
    if updates.get("role") is not None:
        if updates["role"] not in VALID_ROLES:
            raise HTTPException(status_code=400, detail="Rol inválido.")
        set_fields["role"] = updates["role"]
    if updates.get("is_active") is not None:
        set_fields["is_active"] = bool(updates["is_active"])
    if updates.get("password"):
        if len(updates["password"]) < 6:
            raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")
        set_fields["password_hash"] = hash_secret(updates["password"])
    if updates.get("pin") is not None:
        pin_val = updates["pin"].strip()
        set_fields["pin_hash"] = hash_secret(pin_val) if pin_val else ""
    if set_fields:
        db.users.update_one({"id": user_id}, {"$set": set_fields})
    return sanitize_user(db.users.find_one({"id": user_id}))


def delete_user(user_id: int, current_user_id: int) -> bool:
    if user_id == current_user_id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia sesión activa.")
    res = get_db().users.delete_one({"id": user_id})
    return res.deleted_count > 0


def log_audit_event(action: str, entity: str, entity_id: Any, user: Optional[Dict[str, Any]] = None, detail: str = "") -> None:
    try:
        get_db().audit_logs.insert_one({
            "action": action,
            "entity": entity,
            "entity_id": entity_id,
            "username": (user or {}).get("username", "system"),
            "role": (user or {}).get("role", "system"),
            "detail": detail,
            "created_at": now_iso(),
        })
    except Exception:
        pass


def get_current_user(request: Request) -> Dict[str, Any]:
    auth_header = request.headers.get("authorization") or ""
    if not auth_header.lower().startswith("bearer "):
        if not is_initialized():
            raise HTTPException(status_code=401, detail="Configura primero la cuenta de administrador.")
        raise HTTPException(status_code=401, detail="Autenticación requerida.")
    token = auth_header.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    user = get_db().users.find_one({"id": int(payload["sub"]), "is_active": True})
    if not user:
        raise HTTPException(status_code=401, detail="Usuario no encontrado o inactivo.")
    return sanitize_user(user)


def require_roles(*allowed_roles: str):
    def _dep(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if allowed_roles and user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="No tienes permisos para realizar esta acción.")
        return user
    return _dep
