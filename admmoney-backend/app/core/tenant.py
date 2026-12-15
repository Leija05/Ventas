"""Identidad de cada dispositivo/negocio.

Cada dispositivo genera una llave secreta aleatoria (32 caracteres hexadecimales) que guarda
localmente y envía en la cabecera X-Device-Key. Del hash de esa llave sale el código de
instalación (XXXX-XXXX-XXXX-XXXX): es público, se le da al vendedor y NO permite entrar a los datos.
El código identifica al "negocio" (tenant): sus datos y su licencia quedan separados de los demás.
"""
import hashlib
import re
from contextvars import ContextVar
from typing import Optional

_KEY_RE = re.compile(r"^[0-9a-f]{32}$")
_CODE_RE = re.compile(r"^[0-9A-F]{4}(-[0-9A-F]{4}){3}$")

current_tenant: ContextVar[Optional[str]] = ContextVar("current_tenant", default=None)


class NoTenantError(RuntimeError):
    pass


def code_from_key(key: Optional[str]) -> Optional[str]:
    """Código de instalación derivado de la llave del dispositivo; None si la llave no es válida."""
    key = (key or "").strip().lower()
    if not _KEY_RE.match(key):
        return None
    raw = hashlib.sha256(("mipuesto-device:" + key).encode()).hexdigest()[:16].upper()
    return "-".join(raw[i:i + 4] for i in range(0, 16, 4))


def valid_code(code: Optional[str]) -> bool:
    return bool(code and _CODE_RE.match(code.strip().upper()))


def require_tenant() -> str:
    tenant = current_tenant.get()
    if not tenant:
        raise NoTenantError("No se identificó el dispositivo (falta la llave del dispositivo).")
    return tenant
