import random
import urllib.parse
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from ...core.config import (
    MERCADOPAGO_CHECKOUT_URL,
    SELLER_BANK_CLABE,
    SELLER_BANK_HOLDER,
    SELLER_BANK_NAME,
    SELLER_NAME,
    SELLER_WHATSAPP,
    STRIPE_CHECKOUT_URL,
)
from ...core.database import get_db, get_next_sequence
from ...core.rate_limit import client_ip, license_limiter, public_order_limiter
from ...core.time_utils import now_iso
from ...services import auth_service, business_service, license_service

router = APIRouter(prefix="/api", tags=["Negocio y Licencia"])

PLAN_CATALOG = {
    "demo": {"name": "Demo 7 Días", "price": 0, "duration": "7 días"},
    "trimestral": {"name": "Plan Trimestral", "price": 899, "duration": "3 meses"},
    "semestral": {"name": "Plan Semestral", "price": 1599, "duration": "6 meses"},
    "anual": {"name": "Plan Anual", "price": 2799, "duration": "12 meses"},
    "permanente": {"name": "Licencia Permanente", "price": 5499, "duration": "Pago único"},
}


class ActivationRequest(BaseModel):
    token: str = Field(min_length=1, max_length=2000)


class BusinessUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=60)
    slogan: Optional[str] = Field(default=None, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    # Imagen PNG/JPG como data URL (aprox. 500 KB máximo); "" la quita
    logo: Optional[str] = Field(default=None, max_length=700_000, pattern=r"^(data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$")
    business_mode: Optional[str] = Field(default=None, max_length=30)
    currency: Optional[str] = Field(default=None, max_length=10)
    country_code: Optional[str] = Field(default=None, max_length=6)
    timezone: Optional[str] = Field(default=None, max_length=60)
    folio_prefix: Optional[str] = Field(default=None, max_length=6)
    onboarding_completed: Optional[bool] = None


@router.get("/license/status")
def license_status():
    return license_service.get_status()


@router.post("/license/activate")
def license_activate(payload: ActivationRequest, request: Request):
    license_limiter.check(client_ip(request))
    try:
        return license_service.activate(payload.token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/business")
def read_business():
    return business_service.get_business()


@router.put("/business")
def update_business(
    payload: BusinessUpdate,
    admin: dict = Depends(auth_service.require_roles("admin")),
):
    updated = business_service.save_business(payload.model_dump(exclude_none=True))
    auth_service.log_audit_event("update", "business", "business", admin, "Datos del negocio actualizados")
    return updated


class LicenseOrderCreate(BaseModel):
    plan: str = Field(min_length=2, max_length=30)
    business_name: str = Field(min_length=2, max_length=80)
    contact_name: str = Field(min_length=2, max_length=80)
    contact_phone: str = Field(min_length=8, max_length=25)
    install_code: Optional[str] = Field(default="", max_length=30)
    payment_method: str = Field(default="Transferencia SPEI", max_length=40)
    notes: Optional[str] = Field(default="", max_length=300)


@router.get("/public/seller-info")
def get_seller_info():
    """Configuración pública del vendedor para el checkout de licencias en la landing."""
    status = license_service.get_status()
    return {
        "seller_name": SELLER_NAME,
        "seller_whatsapp": SELLER_WHATSAPP,
        "bank_name": SELLER_BANK_NAME,
        "bank_clabe": SELLER_BANK_CLABE,
        "bank_holder": SELLER_BANK_HOLDER,
        "stripe_url": STRIPE_CHECKOUT_URL,
        "mercadopago_url": MERCADOPAGO_CHECKOUT_URL,
        "current_install_code": status.get("install_code", ""),
        "plans": PLAN_CATALOG,
    }


@router.post("/public/license-orders", status_code=201)
def create_license_order(payload: LicenseOrderCreate, request: Request):
    """Registra una solicitud de compra/activación de licencia y genera ficha para WhatsApp."""
    public_order_limiter.check(client_ip(request))
    plan_key = payload.plan.strip().lower()
    if plan_key not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail="Plan seleccionado no válido.")

    plan_info = PLAN_CATALOG[plan_key]
    db = get_db()
    order_id = get_next_sequence("orders")
    folio = f"#LIC-{random.randint(1000, 9999)}"
    install_code = (payload.install_code or "").strip().upper() or license_service.get_status().get("install_code", "")

    doc = {
        "id": order_id,
        "folio": folio,
        "plan": plan_key,
        "plan_name": plan_info["name"],
        "price": plan_info["price"],
        "duration": plan_info["duration"],
        "business_name": payload.business_name.strip(),
        "contact_name": payload.contact_name.strip(),
        "contact_phone": "".join(c for c in payload.contact_phone if c.isdigit()),
        "install_code": install_code,
        "payment_method": payload.payment_method.strip(),
        "notes": (payload.notes or "").strip(),
        "status": "Pendiente",
        "created_at": now_iso(),
    }
    db.license_orders.insert_one(doc)
    doc.pop("_id", None)

    wa_lines = [
        f"SOLICITUD DE LICENCIA MIPUESTO ({folio})",
        f"Plan: {plan_info['name']} ({plan_info['duration']}) - ${plan_info['price']} MXN",
        f"Negocio: {doc['business_name']}",
        f"Contacto: {doc['contact_name']} ({doc['contact_phone']})",
        f"Metodo de pago: {doc['payment_method']}",
        f"Codigo de instalacion: {install_code or 'Por instalar'}",
    ]
    if doc["notes"]:
        wa_lines.append(f"Notas: {doc['notes']}")
    wa_lines.append("Envio este resumen para activar mi licencia.")
    wa_message = "\n".join(wa_lines)

    seller_wa = "".join(c for c in SELLER_WHATSAPP if c.isdigit())
    if seller_wa and len(seller_wa) == 10:
        seller_wa = f"52{seller_wa}"
    wa_url = (
        f"https://wa.me/{seller_wa}?text={urllib.parse.quote(wa_message)}"
        if seller_wa
        else f"https://wa.me/?text={urllib.parse.quote(wa_message)}"
    )

    payment_url = ""
    if "tarjeta" in payload.payment_method.lower() or "mercadopago" in payload.payment_method.lower():
        payment_url = MERCADOPAGO_CHECKOUT_URL or STRIPE_CHECKOUT_URL
    elif "stripe" in payload.payment_method.lower():
        payment_url = STRIPE_CHECKOUT_URL

    return {
        **doc,
        "whatsapp_message": wa_message,
        "whatsapp_url": wa_url,
        "payment_url": payment_url,
    }
