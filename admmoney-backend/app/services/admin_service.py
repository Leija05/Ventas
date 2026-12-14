"""Panel del vendedor: lista de clientes (cada dispositivo), su licencia y un resumen de sus datos."""
from datetime import datetime, timezone
from typing import Optional

from ..core.database import get_raw_db
from ..core.tenant import valid_code
from . import license_service


class AdminError(ValueError):
    pass


def _license_info(code: str, doc: dict) -> dict:
    info = {"plan": None, "customer": doc.get("customer") or None, "expires": None, "active": False, "message": "Sin activar"}
    if doc.get("suspended"):
        info["message"] = "Desactivada por el vendedor"
    elif doc.get("token"):
        try:
            data = license_service.verify_token(doc["token"], code)
            info.update(plan=data.get("plan"), customer=data.get("cliente"), expires=data.get("vence"), active=True, message="Activa")
        except ValueError as error:
            info["message"] = str(error)
    return info


def _counts(db, code: str) -> dict:
    sales = list(db.cookie_sales.aggregate([
        {"$match": {"tenant": code}},
        {"$group": {"_id": None, "n": {"$sum": 1}, "revenue": {"$sum": "$total_revenue"}, "profit": {"$sum": "$profit"},
                    "last": {"$max": "$sale_date"}}}]))
    exp = list(db.expenses.aggregate([{"$match": {"tenant": code}}, {"$group": {"_id": None, "total": {"$sum": "$amount"}}}]))
    s = sales[0] if sales else {}
    return {
        "sales": s.get("n", 0), "revenue": round(s.get("revenue", 0) or 0, 2), "profit": round(s.get("profit", 0) or 0, 2),
        "last_sale": s.get("last"), "products": db.cookie_products.count_documents({"tenant": code}),
        "orders": db.orders.count_documents({"tenant": code}), "expenses": round(exp[0]["total"], 2) if exp else 0,
    }


def list_clients() -> list:
    db = get_raw_db()
    codes: dict = {}
    for doc in db.settings.find({"_id": {"$regex": "^license:"}}):
        codes[doc["_id"].split(":", 1)[1]] = doc
    pending = {}
    for order in db.license_orders.find({}):
        code = order.get("install_code")
        if code:
            codes.setdefault(code, {})
            if order["status"] != "entregado":
                pending[code] = pending.get(code, 0) + 1
    result = []
    for code, doc in codes.items():
        biz = db.settings.find_one({"_id": f"business:{code}"}) or {}
        result.append({"code": code, "business": biz.get("name") or "—", "phone": biz.get("phone") or "",
                       "license": _license_info(code, doc), "pending_orders": pending.get(code, 0), **_counts(db, code)})
    result.sort(key=lambda c: (c["license"]["active"], c["business"]))
    return result


def client_detail(code: str) -> dict:
    if not valid_code(code):
        raise AdminError("Código no válido.")
    db = get_raw_db()
    doc = db.settings.find_one({"_id": f"license:{code}"}) or {}
    biz = db.settings.find_one({"_id": f"business:{code}"}) or {}
    sales = list(db.cookie_sales.find({"tenant": code}, {"_id": 0, "tenant": 0}).sort([("sale_date", -1), ("id", -1)]).limit(15))
    products = list(db.cookie_products.find({"tenant": code}, {"_id": 0, "tenant": 0}).limit(50))
    orders = list(db.license_orders.find({"install_code": code}).sort("created", -1).limit(20))
    return {
        "code": code, "business": biz.get("name") or "—", "slogan": biz.get("slogan") or "", "phone": biz.get("phone") or "",
        "license": _license_info(code, doc), "summary": _counts(db, code),
        "recent_sales": [{k: x.get(k) for k in ("id", "cookie_name", "quantity", "total_revenue", "payment_method", "sale_date", "customer_name")} for x in sales],
        "products": [{k: x.get(k) for k in ("id", "name", "price", "stock", "category")} for x in products],
        "purchases": [{"id": o["_id"], "plan": o["plan"], "method": o["method"], "amount": o["amount"], "status": o["status"], "created": o["created"]} for o in orders],
    }


def set_suspended(code: str, suspended: bool) -> dict:
    if not valid_code(code):
        raise AdminError("Código no válido.")
    get_raw_db().settings.update_one({"_id": f"license:{code}"},
                                     {"$set": {"suspended": suspended, "install_code": code,
                                               "suspended_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}}, upsert=True)
    license_service.invalidate(code)
    return {"code": code, "suspended": suspended}
