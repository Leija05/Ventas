"""Compra de licencias: pedido por WhatsApp o pago con tarjeta (Mercado Pago).

Flujo semi-automático: el cliente crea un pedido (y paga o escribe por WhatsApp), el
vendedor genera el token con su herramienta y lo "entrega" al pedido. La pantalla del
cliente consulta el pedido y se activa sola cuando llega el token. La llave privada de
firma nunca sale de la computadora del vendedor.
"""
import json
import os
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Optional

from ..core.database import get_db
from ..core.tenant import require_tenant
from . import business_service, license_service, notify_service

MP_API = "https://api.mercadopago.com"

# Precios en MXN. Se pueden cambiar con la variable LICENSE_PRICES, p. ej. {"anual": 1500}
DEFAULT_PLANS = {
    "demo": {"name": "Demo", "duration": "7 días", "price": 0},
    "trimestral": {"name": "Trimestral", "duration": "3 meses", "price": 450},
    "semestral": {"name": "Semestral", "duration": "6 meses", "price": 800},
    "anual": {"name": "Anual", "duration": "12 meses", "price": 1400},
    "permanente": {"name": "Permanente", "duration": "Para siempre", "price": 3500},
}
MAX_PENDING = 30


class PurchaseError(ValueError):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def seller_whatsapp() -> str:
    number = re.sub(r"\D", "", os.getenv("SELLER_WHATSAPP", "528674718298"))
    return number if len(number) > 10 else "52" + number


def _mp_token() -> str:
    return os.getenv("MP_ACCESS_TOKEN", "").strip()


def plans() -> dict:
    result = {key: dict(value) for key, value in DEFAULT_PLANS.items()}
    try:
        for key, price in json.loads(os.getenv("LICENSE_PRICES", "{}")).items():
            if key in result and isinstance(price, (int, float)) and price >= 0:
                result[key]["price"] = price
    except (ValueError, AttributeError):
        pass
    return result


def public_plans() -> dict:
    return {
        "plans": [{"id": key, **value, "card": bool(_mp_token()) and value["price"] > 0} for key, value in plans().items()],
        "card_enabled": bool(_mp_token()),
        "whatsapp": seller_whatsapp(),
        "transfer_info": os.getenv("TRANSFER_INFO", "").strip(),
        "currency": "MXN",
    }


def _orders():
    return get_db().license_orders


def whatsapp_url(order: dict) -> str:
    plan = plans()[order["plan"]]
    negocio = order.get("name") or business_service.get_business()["name"]
    precio = f"${order['amount']:,.0f} MXN" if order["amount"] else "gratis"
    if order["status"] == "pagado":
        head = f"Hola, ya pagué con tarjeta la licencia {plan['name']} de MiPuesto (pago {order.get('mp_payment_id')})."
    elif order["method"] == "tarjeta":
        head = f"Hola, intenté pagar con tarjeta la licencia {plan['name']} de MiPuesto y necesito ayuda."
    else:
        head = f"Hola, quiero pagar por transferencia la licencia {plan['name']} ({precio}) de MiPuesto."
    text = f"{head}\nNegocio: {negocio}\nPedido: {order['_id']}\nCódigo de instalación: {order['install_code']}"
    return f"https://wa.me/{seller_whatsapp()}?text={urllib.parse.quote(text)}"


def _public(order: dict) -> dict:
    out = {
        "id": order["_id"], "plan": order["plan"], "amount": order["amount"], "method": order["method"],
        "status": order["status"], "created": order["created"],
        "whatsapp_url": whatsapp_url(order),
    }
    if order["status"] == "entregado":
        out["token"] = order.get("token")
    return out


def create_order(plan: str, method: str, name: str = "", return_url: Optional[str] = None) -> dict:
    catalog = plans()
    if plan not in catalog:
        raise PurchaseError("Plan no válido.")
    if method not in ("whatsapp", "tarjeta"):
        raise PurchaseError("Método de pago no válido.")
    amount = catalog[plan]["price"]
    if method == "tarjeta":
        if not _mp_token():
            raise PurchaseError("El pago con tarjeta aún no está disponible. Pide tu licencia por WhatsApp.")
        if amount <= 0:
            raise PurchaseError("Este plan es gratuito: pídelo por WhatsApp.")
    name = " ".join((name or "").split())
    if len(name) < 2:
        raise PurchaseError("Escribe el nombre de tu negocio.")
    status = license_service.get_status()
    if status["active"]:
        raise PurchaseError("Este sistema ya está activado.")
    code = status["install_code"]

    # Reutiliza un pedido pendiente igual en lugar de crear otro
    existing = _orders().find_one({"install_code": code, "plan": plan, "method": method, "status": "pendiente"})
    if existing:
        order = existing
        if existing.get("name") != name[:60]:
            _orders().update_one({"_id": existing["_id"]}, {"$set": {"name": name[:60]}})
            order["name"] = name[:60]
    else:
        if _orders().count_documents({"status": "pendiente"}) >= MAX_PENDING:
            raise PurchaseError("Hay demasiados pedidos pendientes. Intenta más tarde o escribe por WhatsApp.")
        order = {"_id": secrets.token_hex(8), "plan": plan, "method": method, "amount": amount,
                 "install_code": code, "name": name[:60], "status": "pendiente", "created": _now()}
        _orders().insert_one(order)

    result = _public(order)
    if method == "tarjeta":
        result["checkout_url"] = _create_preference(order, catalog[plan], return_url)
    return result


def get_order(order_id: str, sync: bool = False) -> dict:
    order = _orders().find_one({"_id": order_id})
    if not order or order.get("install_code") != require_tenant():
        raise PurchaseError("Pedido no encontrado.")
    if sync and order["status"] == "pendiente" and order["method"] == "tarjeta" and _mp_token():
        try:
            found = _mp_request(f"/v1/payments/search?external_reference={order_id}&sort=date_created&criteria=desc")
            for payment in found.get("results", []):
                if _check_payment(payment):
                    break
        except PurchaseError:
            pass
        order = _orders().find_one({"_id": order_id})
    return _public(order)


# ------------------------------------------------------------- Mercado Pago

def _mp_request(path: str, payload: Optional[dict] = None) -> dict:
    request = urllib.request.Request(
        MP_API + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Authorization": f"Bearer {_mp_token()}", "Content-Type": "application/json"},
        method="POST" if payload is not None else "GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode())
    except (urllib.error.URLError, ValueError, TimeoutError):
        raise PurchaseError("No se pudo comunicar con Mercado Pago. Intenta de nuevo.")


def _create_preference(order: dict, plan: dict, return_url: Optional[str]) -> str:
    base = return_url if return_url and re.match(r"^https?://[^\s]+$", return_url) else os.getenv("FRONTEND_URL", "")
    body = {
        "items": [{"title": f"Licencia MiPuesto {plan['name']} ({plan['duration']})", "quantity": 1,
                   "currency_id": "MXN", "unit_price": float(order["amount"])}],
        "external_reference": order["_id"],
        "statement_descriptor": "MIPUESTO",
    }
    public_api = os.getenv("PUBLIC_API_URL") or os.getenv("RENDER_EXTERNAL_URL", "")
    if public_api:
        body["notification_url"] = f"{public_api.rstrip('/')}/api/license/mp-webhook"
    if base:
        sep = "&" if "?" in base else "?"
        back = f"{base}{sep}pedido={order['_id']}"
        body["back_urls"] = {"success": back, "pending": back, "failure": back}
        if base.startswith("https://"):
            body["auto_return"] = "approved"
    pref = _mp_request("/checkout/preferences", body)
    url = pref.get("init_point")
    if not url:
        raise PurchaseError("Mercado Pago no devolvió el enlace de pago.")
    return url


def _check_payment(payment: dict) -> bool:
    """Marca el pedido como pagado solo si el pago está aprobado y por el monto correcto."""
    order = _orders().find_one({"_id": str(payment.get("external_reference") or "")})
    if not order or payment.get("status") != "approved":
        return False
    if float(payment.get("transaction_amount") or 0) + 0.001 < float(order["amount"]):
        return False
    if order["status"] == "pendiente":
        done = _orders().update_one({"_id": order["_id"], "status": "pendiente"},
                                    {"$set": {"status": "pagado", "paid_at": _now(), "mp_payment_id": str(payment.get("id"))}})
        if done.modified_count:  # solo la primera confirmación avisa (el aviso de MP puede llegar repetido)
            plan = plans().get(order["plan"], {"name": order["plan"]})
            notify_service.notify_seller(
                f"💳 Pago confirmado en MiPuesto\nNegocio: {order.get('name') or '—'}\nPlan: {plan['name']}\n"
                f"Monto: ${order['amount']:,.0f} MXN\nPedido: {order['_id']}\nCódigo: {order['install_code']}\n"
                "Entrégale su licencia en generar_licencia.py → Pedidos de compra.")
    return True


def handle_webhook(payment_id: str) -> bool:
    if not _mp_token() or not re.fullmatch(r"\d{4,20}", payment_id or ""):
        return False
    return _check_payment(_mp_request(f"/v1/payments/{payment_id}"))


# ------------------------------------------------------------------ vendedor

def admin_enabled() -> bool:
    return bool(os.getenv("LICENSE_ADMIN_KEY", "").strip())


def admin_key_ok(key: Optional[str]) -> bool:
    expected = os.getenv("LICENSE_ADMIN_KEY", "").strip()
    return bool(expected and key and secrets.compare_digest(key.encode(), expected.encode()))


def list_orders() -> list:
    orders = list(_orders().find({}).sort("created", -1).limit(100))
    return [{**{k: o.get(k) for k in ("plan", "method", "amount", "install_code", "name", "status", "created", "paid_at", "mp_payment_id")},
             "id": o["_id"]} for o in orders]


def deliver(order_id: str, token: str) -> dict:
    order = _orders().find_one({"_id": order_id})
    if not order:
        raise PurchaseError("Pedido no encontrado.")
    try:
        license_service.verify_token(token.strip(), order["install_code"])
    except ValueError as error:
        raise PurchaseError(f"El token no corresponde a este pedido: {error}")
    _orders().update_one({"_id": order_id}, {"$set": {"status": "entregado", "token": token.strip(), "delivered_at": _now()}})
    return {"id": order_id, "status": "entregado"}
