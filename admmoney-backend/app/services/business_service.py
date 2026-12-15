"""Datos del puesto: cada comprador pone su nombre, teléfono y logo."""
from ..core.database import get_db
from ..core.tenant import require_tenant

DEFAULTS = {"name": "Mi Puesto", "slogan": "Comida y antojitos", "phone": "", "logo": "",
            "email": "", "report_weekly": False, "report_monthly": False}
BOOL_FIELDS = {"report_weekly", "report_monthly"}


def get_business() -> dict:
    doc = get_db().settings.find_one({"_id": f"business:{require_tenant()}"}) or {}
    return {key: doc.get(key) or default for key, default in DEFAULTS.items()}


def save_business(data: dict) -> dict:
    changes = {}
    for key, value in data.items():
        if key not in DEFAULTS or value is None:
            continue
        changes[key] = bool(value) if key in BOOL_FIELDS else str(value).strip()
    if changes:
        get_db().settings.update_one({"_id": f"business:{require_tenant()}"}, {"$set": changes}, upsert=True)
    return get_business()
