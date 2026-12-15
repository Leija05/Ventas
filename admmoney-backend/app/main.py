import os
import traceback
from typing import Optional
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from pathlib import Path
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .core.config import CORS_ORIGINS, UPLOAD_DIR
from .core.database import get_raw_db, init_db
from .core.tenant import code_from_key, current_tenant, valid_code
from .services import license_service
from .api.routers.business import router as business_router
from .api.routers.expenses import router as expenses_router
from .api.routers.cookies import router as cookies_router
from .api.routers.orders import router as orders_router
from .api.routers.scanner import router as scanner_router
from .api.routers.analytics import router as analytics_router, reports_router
from .api.routers.promotions import router as promotions_router
from .api.routers.customers import router as customers_router
from .api.routers.tickets import router as tickets_router
from .api.routers.public_orders import router as public_orders_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize database tables and seeds
    init_db()
    from .services.report_delivery import start_scheduler
    start_scheduler()
    yield
    # Shutdown

app = FastAPI(
    title="MiPuesto API",
    description="Backend API de punto de venta para puestos de comida: ventas, pedidos, gastos e inventario.",
    version="2.1.0",
    lifespan=lifespan
)

# Bloqueo por licencia. Se registra antes que CORS para que CORS lo envuelva.
OPEN_PATHS = {"/health", "/api/health", "/admin", "/docs", "/openapi.json", "/redoc",
              "/api/license/plans", "/api/license/mp-webhook"}
# Páginas/endpoints que el público de cada negocio usa sin llave de dispositivo: se identifican con ?t=CÓDIGO
PUBLIC_GET_BY_CODE = {"/menu", "/pedir", "/api/public/menu", "/api/public/promotions", "/api/public/settings/whatsapp"}
PUBLIC_POST_BY_CODE = {"/api/public/orders"}
# PDF que el dueño abre desde la app (sin poder enviar cabeceras): acepta la llave por ?k=
PDF_BY_KEY = {"/analytics/daily-summary/pdf", "/api/analytics/daily-summary/pdf", "/api/reports/pdf"}
TICKET_PREFIXES = ("/tickets/", "/api/tickets/", "/t/", "/api/t/")


def _tenant_from_ticket(path: str):
    """Los tickets compartidos con el cliente final se identifican por su token (largo y aleatorio)."""
    parts = [p for p in path.split("/") if p]
    for token in parts[1:3]:
        if len(token) >= 16:
            raw = get_raw_db()
            for coll in (raw.orders, raw.cookie_sales):
                doc = coll.find_one({"ticket_token": token}, {"tenant": 1})
                if doc and doc.get("tenant"):
                    return doc["tenant"]
    return None


@app.middleware("http")
async def require_license(request: Request, call_next):
    if request.method == "OPTIONS":
        return await call_next(request)
    path = request.url.path
    tenant = code_from_key(request.headers.get("x-device-key"))
    if not tenant:
        code = request.query_params.get("t", "").strip().upper()
        if valid_code(code) and ((request.method == "GET" and path in PUBLIC_GET_BY_CODE) or
                                 (request.method == "POST" and path in PUBLIC_POST_BY_CODE)):
            tenant = code
    if not tenant and request.method == "GET" and path in PDF_BY_KEY:
        tenant = code_from_key(request.query_params.get("k"))
    if not tenant and request.method == "GET" and path.startswith(TICKET_PREFIXES):
        tenant = await run_in_threadpool(_tenant_from_ticket, path)
    marker = current_tenant.set(tenant)
    try:
        if path in OPEN_PATHS or path.startswith(("/api/license/admin/", "/uploads/")):
            return await call_next(request)
        if not tenant:
            return JSONResponse(status_code=400, content={"detail": "No se identificó el dispositivo. Actualiza la aplicación.", "error": "DeviceRequired"})
        if path.startswith("/api/license/"):
            return await call_next(request)
        status = await run_in_threadpool(license_service.get_status)
        if not status["active"]:
            return JSONResponse(status_code=403, content={"detail": status["message"], "error": "LicenseRequired"})
        return await call_next(request)
    finally:
        current_tenant.reset(marker)


@app.get("/admin", response_class=HTMLResponse, include_in_schema=False)
def admin_panel():
    return HTMLResponse((Path(__file__).parent / "assets" / "admin.html").read_text(encoding="utf-8"),
                        headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex"})


# CORS configuration: allow_origin_regex matches any http/https origin (localhost, Expo, Render, Vercel)
# without triggering browser violations of credential wildcards
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Global exception handler ensures 500 errors always return CORS headers so browsers don't report 'CORS Missing Allow Origin'
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    traceback.print_exc()
    origin = request.headers.get("origin", "*")
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc), "error": "InternalServerError"},
        headers={
            "Access-Control-Allow-Origin": origin if origin else "*",
            "Access-Control-Allow-Credentials": "true",
        }
    )

# Static files for receipt uploads
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# Include Routers
app.include_router(business_router)
app.include_router(expenses_router)
app.include_router(cookies_router)
app.include_router(orders_router)
app.include_router(scanner_router)
app.include_router(analytics_router)
app.include_router(reports_router)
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
        "version": "2.1.0"
    }

# Root aliases for legacy or direct PDF endpoints without /api prefix
@app.get("/orders/{order_id}/pdf", tags=["Orders & Baking Pipeline"])
def get_order_ticket_pdf_alias(order_id: int, note: Optional[str] = None):
    from .api.routers.orders import get_order_ticket_pdf
    return get_order_ticket_pdf(order_id=order_id, note=note)

@app.get("/cookies/sales/{sale_id}/pdf", tags=["Cookies & Inventory"])
def get_cookie_sale_ticket_pdf_alias(sale_id: int, note: Optional[str] = None):
    from .api.routers.cookies import get_cookie_sale_ticket_pdf
    return get_cookie_sale_ticket_pdf(sale_id=sale_id, note=note)

@app.get("/analytics/daily-summary/pdf", tags=["Analytics"])
def get_daily_summary_pdf_alias(date: Optional[str] = None):
    from .api.routers.analytics import get_daily_summary_pdf
    return get_daily_summary_pdf(date=date)

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)

