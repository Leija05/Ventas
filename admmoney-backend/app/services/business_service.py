"""Datos del puesto: cada comprador pone su nombre, teléfono y logo."""
from ..core.database import get_db

DEFAULTS = {"name": "Mi Puesto", "slogan": "Comida y antojitos", "phone": "", "logo": ""}


def get_business() -> dict:
    doc = get_db().settings.find_one({"_id": "business"}) or {}
    return {key: doc.get(key) or default for key, default in DEFAULTS.items()}


def save_business(data: dict) -> dict:
    changes = {key: value.strip() for key, value in data.items() if key in DEFAULTS and value is not None}
    if changes:
        get_db().settings.update_one({"_id": "business"}, {"$set": changes}, upsert=True)
    return get_business()
