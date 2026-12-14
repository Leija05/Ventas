from typing import List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from ...models.schemas import BakingSheetResponse, OrderCreate, OrderResponse, OrderUpdate
from ...services import auth_service
from ...services.order_service import OrderService

router = APIRouter(prefix="/api/orders", tags=["Orders & Baking Pipeline"])


@router.get("", response_model=List[OrderResponse])
def get_orders(
    status: Optional[str] = Query(None),
    delivery_date: Optional[str] = Query(None),
    customer_name: Optional[str] = Query(None),
    payment_status: Optional[str] = Query(None),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    return OrderService.get_orders(
        status=status,
        delivery_date=delivery_date,
        customer_name=customer_name,
        payment_status=payment_status,
    )


@router.get("/baking-sheet", response_model=BakingSheetResponse)
def get_baking_sheet(
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    return OrderService.get_baking_sheet(from_date=from_date, to_date=to_date)


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(
    order_id: int,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    order = OrderService.get_by_id(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return order


@router.post("", response_model=OrderResponse, status_code=201)
def create_order(
    data: OrderCreate,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    return OrderService.create_order(data)


@router.put("/{order_id}", response_model=OrderResponse)
def update_order(
    order_id: int,
    data: OrderUpdate,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    updated = OrderService.update_order(order_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return updated


@router.patch("/{order_id}/status", response_model=OrderResponse)
def update_order_status(
    order_id: int,
    status: str = Body(..., embed=True),
    user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    updated = OrderService.update_order_status(order_id, status)
    if not updated:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    auth_service.log_audit_event("status", "order", order_id, user, f"Estado -> {status}")
    return updated


@router.delete("/{order_id}")
def delete_order(
    order_id: int,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    deleted = OrderService.delete_order(order_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    auth_service.log_audit_event("delete", "order", order_id, user)
    return {"message": "Pedido eliminado correctamente"}


@router.get("/{order_id}/pdf")
def get_order_ticket_pdf(
    order_id: int,
    note: Optional[str] = Query(None),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    from fastapi import Response
    from ...core.database import get_db
    from ...services.pdf_service import create_order_ticket_pdf
    db = get_db()
    order = db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    pdf_bytes = create_order_ticket_pdf(order, note=note)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename=ticket_pedido_{order_id}.pdf"},
    )
