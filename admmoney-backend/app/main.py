import os
import traceback
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api.routers.analytics import router as analytics_router
from .api.routers.auth import router as auth_router
from .api.routers.business import router as business_router
from .api.routers.cookies import router as cookies_router
from .api.routers.customers import router as customers_router
from .api.routers.expenses import router as expenses_router
from .api.routers.orders import router as orders_router
from .api.routers.pos import router as pos_router
from .api.routers.promotions import router as promotions_router
from .api.routers.public_orders import router as public_orders_router
from .api.routers.scanner import router as scanner_router
from .api.routers.tickets import router as tickets_router
from .core.config import CORS_ORIGINS, UPLOAD_DIR
from .core.database import init_db
from .services import auth_service, license_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="MiPuesto API",
    description="Backend API de punto de venta para negocios de comida: ventas, pedidos, caja, gastos e inventario.",
    version="2.2.0",
    lifespan=lifespan,
)

# Bloqueo por licencia. Se registra antes que CORS para que CORS lo envuelva.
OPEN_PATHS = {
    "/health",
    "/api/health",
    "/api/license/status",
    "/api/license/activate",
    "/api/public/seller-info",
    "/api/public/license-orders",
}


@app.middleware("http")
async def require_license(request: Request, call_next):
    if request.method != "OPTIONS" and request.url.path not in OPEN_PATHS:
        status = await run_in_threadpool(license_service.get_status)
        if not status["active"]:
            return JSONResponse(status_code=403, content={"detail": status["message"], "error": "LicenseRequired"})
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    return response


# CORS configuration: credentials only allowed when explicit origins are specified (never with '*')
_allow_all = "*" in CORS_ORIGINS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _allow_all else CORS_ORIGINS,
    allow_credentials=not _allow_all,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    traceback.print_exc()
    origin = request.headers.get("origin")
    headers = {}
    if _allow_all:
        headers["Access-Control-Allow-Origin"] = "*"
    elif origin and origin in CORS_ORIGINS:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        status_code=500,
        content={"detail": "Error interno del servidor.", "error": "InternalServerError"},
        headers=headers,
    )


app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# Routers
app.include_router(auth_router)
app.include_router(business_router)
app.include_router(pos_router)
app.include_router(expenses_router)
app.include_router(cookies_router)
app.include_router(orders_router)
app.include_router(scanner_router)
app.include_router(analytics_router)
app.include_router(promotions_router)
app.include_router(customers_router)
app.include_router(tickets_router)
app.include_router(public_orders_router)


@app.get("/api/health", tags=["Health"])
@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": "MiPuesto API",
        "version": "2.2.0",
    }


@app.get("/orders/{order_id}/pdf", tags=["Orders & Baking Pipeline"])
def get_order_ticket_pdf_alias(
    order_id: int,
    note: Optional[str] = None,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier", "kitchen")),
):
    from .api.routers.orders import get_order_ticket_pdf
    return get_order_ticket_pdf(order_id=order_id, note=note, _user=_user)


@app.get("/cookies/sales/{sale_id}/pdf", tags=["Cookies & Inventory"])
def get_cookie_sale_ticket_pdf_alias(
    sale_id: int,
    note: Optional[str] = None,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    from .api.routers.cookies import get_sale_ticket_pdf
    return get_sale_ticket_pdf(sale_id=sale_id, note=note, _user=_user)


@app.get("/analytics/daily-summary/pdf", tags=["Analytics"])
def get_daily_summary_pdf_alias(
    date: Optional[str] = None,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    from .api.routers.analytics import get_daily_summary_pdf
    return get_daily_summary_pdf(date=date, _user=_user)


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)
