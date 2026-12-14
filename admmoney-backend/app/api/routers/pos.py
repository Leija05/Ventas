from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field

from ...core.database import get_db
from ...services import auth_service
from ...services.pdf_service import create_cash_shift_pdf
from ...services.pos_service import PosService

router = APIRouter(prefix="/api/pos", tags=["POS y Corte de Caja"])


class CheckoutItem(BaseModel):
    product_id: int
    quantity: int = Field(..., gt=0)
    unit_price: Optional[float] = None


class CheckoutRequest(BaseModel):
    items: List[CheckoutItem]
    customer_name: Optional[str] = "Cliente Mostrador"
    payment_method: Optional[str] = "Efectivo"
    amount_tendered: Optional[float] = 0.0
    notes: Optional[str] = ""
    promotion_id: Optional[int] = None
    promotion_name: Optional[str] = None
    discount_amount: Optional[float] = 0.0
    sale_date: Optional[str] = None


class OpenShiftRequest(BaseModel):
    opening_cash: float = Field(default=0.0, ge=0.0)
    notes: Optional[str] = ""


class CashMovementRequest(BaseModel):
    type: str = Field(..., pattern="^(in|out)$")
    amount: float = Field(..., gt=0.0)
    reason: Optional[str] = ""


class CloseShiftRequest(BaseModel):
    counted_cash: float = Field(..., ge=0.0)
    notes: Optional[str] = ""


@router.post("/checkout", status_code=201)
def pos_checkout(
    payload: CheckoutRequest,
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    ticket = PosService.checkout(payload.model_dump(), user=user)
    auth_service.log_audit_event("checkout", "sale_ticket", ticket["id"], user, f"Folio {ticket['folio']} Total ${ticket['total_amount']}")
    return ticket


@router.get("/shifts/current")
def get_current_shift(user: dict = Depends(auth_service.require_roles("admin", "cashier"))):
    return {"shift": PosService.get_current_shift()}


@router.get("/shifts")
def list_shifts(
    limit: int = Query(20, ge=1, le=100),
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    return PosService.list_shifts(limit=limit)


@router.post("/shifts/open", status_code=201)
def open_shift(
    payload: OpenShiftRequest,
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    shift = PosService.open_shift(payload.opening_cash, payload.notes or "", user=user)
    auth_service.log_audit_event("open_shift", "cash_shift", shift["id"], user, f"Fondo inicial ${shift['opening_cash']}")
    return shift


@router.post("/shifts/movement")
def add_shift_movement(
    payload: CashMovementRequest,
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    shift = PosService.add_movement(payload.type, payload.amount, payload.reason or "", user=user)
    auth_service.log_audit_event("cash_movement", "cash_shift", shift["id"], user, f"{payload.type} ${payload.amount}: {payload.reason}")
    return shift


@router.post("/shifts/close")
def close_shift(
    payload: CloseShiftRequest,
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    closed = PosService.close_shift(payload.counted_cash, payload.notes or "", user=user)
    auth_service.log_audit_event("close_shift", "cash_shift", closed["id"], user, f"Contado ${closed['counted_cash']} vs Esperado ${closed['expected_cash']}")
    return closed


@router.get("/shifts/{shift_id}/pdf")
def get_shift_pdf(
    shift_id: int,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    shift = get_db().cash_shifts.find_one({"id": shift_id}, {"_id": 0})
    if not shift:
        raise HTTPException(status_code=404, detail="Turno de caja no encontrado")
    if shift.get("status") == "open":
        shift = PosService._compute_shift_metrics(shift)
    pdf_bytes = create_cash_shift_pdf(shift)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename=corte_caja_{shift_id}.pdf"},
    )
