"""Datos del negocio: nombre, giro, moneda, código de país, modo operativo y logo."""
from ..core.database import get_db

DEFAULTS = {
    "name": "Mi Puesto",
    "slogan": "Comida y antojitos",
    "phone": "",
    "logo": "",
    "business_mode": "fast_food",  # "fast_food" | "bakery_orders" | "cafe"
    "currency": "MXN",
    "country_code": "52",
    "timezone": "America/Mexico_City",
    "folio_prefix": "MP",
    "onboarding_completed": False,
}

VALID_MODES = {"fast_food", "bakery_orders", "cafe"}


def get_business() -> dict:
    doc = get_db().settings.find_one({"_id": "business"}) or {}
    result = {}
    for key, default in DEFAULTS.items():
        val = doc.get(key)
        if val is None or val == "":
            result[key] = default
        else:
            result[key] = val
    return result


def save_business(data: dict) -> dict:
    changes = {}
    for key, value in data.items():
        if key not in DEFAULTS or value is None:
            continue
        if isinstance(value, bool):
            changes[key] = value
        elif isinstance(value, str):
            cleaned = value.strip()
            if key == "business_mode" and cleaned not in VALID_MODES:
                continue
            if key == "country_code":
                cleaned = "".join(c for c in cleaned if c.isdigit()) or "52"
            if key == "folio_prefix":
                cleaned = "".join(c for c in cleaned.upper() if c.isalnum())[:4] or "MP"
            changes[key] = cleaned
    if changes:
        get_db().settings.update_one({"_id": "business"}, {"$set": changes}, upsert=True)
    return get_business()
