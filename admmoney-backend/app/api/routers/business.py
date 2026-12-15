from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from ...services import business_service, license_service, purchase_service, admin_service, notify_service, report_delivery

router = APIRouter(prefix="/api", tags=["Negocio y Licencia"])


class ActivationRequest(BaseModel):
    token: str = Field(min_length=1, max_length=2000)


class BusinessUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=60)
    slogan: Optional[str] = Field(default=None, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    # Imagen PNG/JPG como data URL (aprox. 500 KB máximo); "" la quita
    email: Optional[str] = Field(default=None, max_length=120, pattern=r"^([^@\s]+@[^@\s]+\.[^@\s]+)?$")
    report_weekly: Optional[bool] = None
    report_monthly: Optional[bool] = None
    logo: Optional[str] = Field(default=None, max_length=700_000, pattern=r"^(data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$")


@router.get("/license/status")
def license_status():
    return license_service.get_status()


@router.post("/license/activate")
def license_activate(payload: ActivationRequest):
    try:
        return license_service.activate(payload.token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/business")
def read_business():
    return business_service.get_business()


@router.put("/business")
def update_business(payload: BusinessUpdate):
    result = business_service.save_business(payload.model_dump(exclude_none=True))
    report_delivery.init_markers()
    return result


# ---------------------------------------------------------------- compra de licencia

class OrderRequest(BaseModel):
    plan: str = Field(max_length=20)
    method: str = Field(max_length=20)
    name: str = Field(default="", max_length=60)
    return_url: Optional[str] = Field(default=None, max_length=300)


class DeliverRequest(BaseModel):
    token: str = Field(min_length=1, max_length=2000)


def _purchase(call, *args, **kwargs):
    try:
        return call(*args, **kwargs)
    except purchase_service.PurchaseError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/license/plans")
def license_plans():
    return purchase_service.public_plans()


@router.post("/license/orders")
def license_create_order(payload: OrderRequest):
    return _purchase(purchase_service.create_order, payload.plan, payload.method, payload.name, payload.return_url)


@router.get("/license/orders/{order_id}")
def license_get_order(order_id: str, sync: bool = False):
    return _purchase(purchase_service.get_order, order_id, sync)


@router.api_route("/license/mp-webhook", methods=["GET", "POST"])
async def license_mp_webhook(request: Request):
    """Aviso de Mercado Pago. No se confía en el contenido: se consulta el pago directamente a Mercado Pago."""
    payment_id = request.query_params.get("data.id") or request.query_params.get("id") or ""
    if not payment_id:
        try:
            payment_id = str(((await request.json()).get("data") or {}).get("id") or "")
        except Exception:
            payment_id = ""
    try:
        purchase_service.handle_webhook(payment_id)
    except purchase_service.PurchaseError:
        pass
    return {"ok": True}


def _admin(key: Optional[str]):
    if not purchase_service.admin_enabled():
        raise HTTPException(status_code=404, detail="No disponible.")
    if not purchase_service.admin_key_ok(key):
        raise HTTPException(status_code=401, detail="Llave de administrador incorrecta.")


@router.get("/license/admin/orders")
def license_admin_orders(x_admin_key: Optional[str] = Header(default=None)):
    _admin(x_admin_key)
    return {"orders": purchase_service.list_orders()}


@router.post("/license/admin/orders/{order_id}/deliver")
def license_admin_deliver(order_id: str, payload: DeliverRequest, x_admin_key: Optional[str] = Header(default=None)):
    _admin(x_admin_key)
    return _purchase(purchase_service.deliver, order_id, payload.token)


class SuspendRequest(BaseModel):
    suspended: bool


def _admin_call(call, *args):
    try:
        return call(*args)
    except admin_service.AdminError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/license/admin/clients")
def license_admin_clients(x_admin_key: Optional[str] = Header(default=None)):
    _admin(x_admin_key)
    return {"clients": admin_service.list_clients()}


@router.get("/license/admin/clients/{code}")
def license_admin_client(code: str, x_admin_key: Optional[str] = Header(default=None)):
    _admin(x_admin_key)
    return _admin_call(admin_service.client_detail, code.upper())


@router.post("/license/admin/clients/{code}/suspend")
def license_admin_suspend(code: str, payload: SuspendRequest, x_admin_key: Optional[str] = Header(default=None)):
    _admin(x_admin_key)
    return _admin_call(admin_service.set_suspended, code.upper(), payload.suspended)


@router.post("/license/admin/notify-test")
def license_admin_notify_test(x_admin_key: Optional[str] = Header(default=None)):
    """Envía un WhatsApp de prueba a tu número para comprobar la configuración de avisos."""
    _admin(x_admin_key)
    if not notify_service.configured():
        raise HTTPException(status_code=400, detail="No hay proveedor de avisos configurado (CALLMEBOT_APIKEY o WHATSAPP_CLOUD_*).")
    try:
        notify_service.send_now("✅ Prueba de avisos de MiPuesto: si lees esto, recibirás un mensaje cada vez que se confirme un pago.")
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"No se pudo enviar: {error}")
    return {"ok": True, "provider": notify_service.provider()}


@router.post("/license/admin/reports/run")
@router.get("/license/admin/reports/run")
def license_admin_run_reports(x_admin_key: Optional[str] = Header(default=None)):
    """Para un cron externo (p. ej. cron-job.org) una vez al día: manda los reportes semanales/mensuales que toquen."""
    _admin(x_admin_key)
    return report_delivery.run_due_reports()
