from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from ...models.schemas import (
    IngredientCreate, IngredientUpdate, IngredientPurchaseCreate, IngredientResponse,
    CookieProductCreate, CookieProductUpdate, CookieProductResponse,
    CookieSaleCreate, CookieSaleUpdate, CookieSaleResponse,
    BatchScaleResponse, ProductionCapacityResponse,
    BakeBatchRequest, BakeBatchResponse
)
from ...services import auth_service
from ...services.cookie_service import CookieService

router = APIRouter(prefix="/api/cookies", tags=["Cookies & Inventory"])

# ----------------- INSUMOS / INGREDIENTES & SMART INVENTORY ----------------- #
@router.get("/ingredients", response_model=List[IngredientResponse])
def get_ingredients(
    type: Optional[str] = Query(None, description="edible or packaging"),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    return CookieService.get_ingredients(ing_type=type)

@router.get("/stock-alerts", response_model=List[IngredientResponse])
def get_stock_alerts(_user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen"))):
    return CookieService.get_stock_alerts()

@router.post("/ingredients", response_model=IngredientResponse, status_code=201)
def create_ingredient(
    data: IngredientCreate,
    _user: dict = Depends(auth_service.require_roles("admin")),
):
    return CookieService.create_ingredient(data)

@router.post("/ingredients/{ingredient_id}/purchase", response_model=IngredientResponse)
def record_stock_purchase(
    ingredient_id: int,
    data: IngredientPurchaseCreate,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    updated = CookieService.record_stock_purchase(ingredient_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Insumo no encontrado")
    return updated

@router.put("/ingredients/{ingredient_id}", response_model=IngredientResponse)
def update_ingredient(
    ingredient_id: int,
    data: IngredientUpdate,
    _user: dict = Depends(auth_service.require_roles("admin")),
):
    updated = CookieService.update_ingredient(ingredient_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Insumo no encontrado")
    return updated

@router.delete("/ingredients/{ingredient_id}")
def delete_ingredient(
    ingredient_id: int,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    deleted = CookieService.delete_ingredient(ingredient_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Insumo no encontrado")
    auth_service.log_audit_event("delete", "ingredient", ingredient_id, user)
    return {"message": "Insumo eliminado"}

# ----------------- PRODUCTOS / RECETAS / ESCALADO ----------------- #
@router.get("/products", response_model=List[CookieProductResponse])
def get_cookie_products(
    category: Optional[str] = Query(None),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    return CookieService.get_cookies(category=category)

@router.get("/products/{cookie_id}", response_model=CookieProductResponse)
def get_cookie_product(
    cookie_id: int,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    cookie = CookieService.get_cookie_by_id(cookie_id)
    if not cookie:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return cookie

@router.post("/products", response_model=CookieProductResponse, status_code=201)
def create_cookie_product(
    data: CookieProductCreate,
    _user: dict = Depends(auth_service.require_roles("admin")),
):
    return CookieService.create_cookie(data)

@router.put("/products/{cookie_id}", response_model=CookieProductResponse)
def update_cookie_product(
    cookie_id: int,
    data: CookieProductUpdate,
    _user: dict = Depends(auth_service.require_roles("admin")),
):
    updated = CookieService.update_cookie(cookie_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return updated

@router.delete("/products/{cookie_id}")
def delete_cookie_product(
    cookie_id: int,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    deleted = CookieService.delete_cookie(cookie_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    auth_service.log_audit_event("delete", "product", cookie_id, user)
    return {"message": "Producto desactivado"}

@router.post("/products/{cookie_id}/bake", response_model=BakeBatchResponse)
def bake_cookie_batch(
    cookie_id: int,
    data: BakeBatchRequest,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    try:
        return CookieService.bake_batch(cookie_id, batches=data.batches)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

@router.patch("/products/{cookie_id}/stock", response_model=CookieProductResponse)
def adjust_cookie_stock(
    cookie_id: int,
    new_stock: float = Query(..., ge=0),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    updated = CookieService.adjust_stock(cookie_id, new_stock=new_stock)
    if not updated:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return updated

# ----------------- HERRAMIENTAS: BATCH SCALER & CAPACIDAD ----------------- #
@router.get("/batch-scaler", response_model=BatchScaleResponse)
def scale_cookie_batch(
    product_id: int = Query(..., description="ID del producto a escalar"),
    target_units: int = Query(..., ge=1, description="Meta de producción en piezas"),
    waste_pct: Optional[float] = Query(None, description="Porcentaje de merma personalizado"),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    result = CookieService.scale_batch(product_id, target_units, custom_waste_pct=waste_pct)
    if not result:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return result

@router.get("/production-capacity", response_model=ProductionCapacityResponse)
def get_production_capacity(_user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen"))):
    return CookieService.calculate_production_capacity()

# ----------------- VENTAS DE MOSTRADOR ----------------- #
@router.get("/sales", response_model=List[CookieSaleResponse])
def get_cookie_sales(
    limit: int = Query(50, ge=1, le=200),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    return CookieService.get_sales(limit=limit)

@router.post("/sales", response_model=CookieSaleResponse, status_code=201)
def register_cookie_sale(
    data: CookieSaleCreate,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    try:
        return CookieService.register_sale(data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.put("/sales/{sale_id}", response_model=CookieSaleResponse)
def update_cookie_sale(
    sale_id: int,
    data: CookieSaleUpdate,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    updated = CookieService.update_sale(sale_id, data.model_dump(exclude_unset=True))
    if not updated:
        raise HTTPException(status_code=404, detail="Venta no encontrada")
    auth_service.log_audit_event("update", "sale", sale_id, user)
    return updated

@router.delete("/sales/{sale_id}")
def delete_cookie_sale(
    sale_id: int,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    deleted = CookieService.delete_sale(sale_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Venta no encontrada")
    auth_service.log_audit_event("delete", "sale", sale_id, user)
    return {"message": "Venta eliminada"}

@router.get("/sales/{sale_id}/pdf")
def get_sale_ticket_pdf(
    sale_id: int,
    note: Optional[str] = Query(None),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    from fastapi import Response
    from ...core.database import get_db
    from ...services.pdf_service import create_sale_ticket_pdf
    db = get_db()
    sale = db.cookie_sales.find_one({"id": sale_id}, {"_id": 0})
    if not sale:
        raise HTTPException(status_code=404, detail="Venta no encontrada")
    pdf_bytes = create_sale_ticket_pdf(sale, note=note)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename=ticket_venta_{sale_id}.pdf"}
    )

# ----------------- ANALÍTICA DE PRODUCTOS ----------------- #
@router.get("/analytics")
def get_cookie_analytics(_user: dict = Depends(auth_service.require_roles("admin"))):
    return CookieService.get_cookie_analytics()
