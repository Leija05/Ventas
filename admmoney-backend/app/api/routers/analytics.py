from typing import Optional
from fastapi import APIRouter, HTTPException, Query, Response
from ...services.analytics_service import AnalyticsService
from ...services.pdf_service import create_daily_summary_pdf
from ...services import report_service, report_delivery

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])
reports_router = APIRouter(prefix="/api/reports", tags=["Reportes"])

@router.get("/summary")
def get_overall_summary():
    return AnalyticsService.get_overall_summary()

@router.get("/daily-summary")
def get_daily_summary(date: Optional[str] = Query(None, description="Fecha YYYY-MM-DD")):
    return AnalyticsService.get_daily_summary(date)

@router.get("/daily-summary/pdf")
def get_daily_summary_pdf(date: Optional[str] = Query(None, description="Fecha YYYY-MM-DD")):
    summary = AnalyticsService.get_daily_summary(date)
    pdf_bytes = create_daily_summary_pdf(summary)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename=resumen_dia_{summary.get('date', 'hoy')}.pdf"}
    )



# ---------------------------------------------------------------- reportes por periodo

def _report(period, date_, start, end):
    try:
        return report_service.get_report(period, date_, start, end)
    except report_service.ReportError as error:
        raise HTTPException(status_code=400, detail=str(error))


@reports_router.get("")
def get_report(period: str = "week", date: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None):
    return _report(period, date, start, end)


@reports_router.get("/text")
def get_report_text(period: str = "week", date: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None):
    return {"text": report_service.report_text(_report(period, date, start, end))}


@reports_router.get("/pdf")
def get_report_pdf(period: str = "week", date: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None):
    r = _report(period, date, start, end)
    return Response(content=report_service.report_pdf(r), media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=reporte_{r['start']}_{r['end']}.pdf"})


@reports_router.post("/send")
def send_report_email(period: str = "week", date: Optional[str] = None):
    """Manda el reporte al correo guardado del negocio (botón «Enviarme por correo»)."""
    try:
        to = report_delivery.send_report(period, date)
    except (RuntimeError, report_service.ReportError) as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=502, detail="No se pudo enviar el correo. Revisa que la dirección sea correcta.")
    return {"ok": True, "to": to}
