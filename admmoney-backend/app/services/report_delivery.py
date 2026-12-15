"""Envío de reportes por correo: a demanda y automático (semanal y mensual)."""
import logging
import threading
import time
from datetime import date, timedelta
from typing import Optional

from ..core.database import get_db, get_raw_db
from ..core.tenant import current_tenant, require_tenant
from . import business_service, email_service, license_service, report_service

log = logging.getLogger("mipuesto.reports")


def _prev_week_start(today: date) -> date:
    return today - timedelta(days=today.weekday() + 7)


def _prev_month_start(today: date) -> date:
    return (today.replace(day=1) - timedelta(days=1)).replace(day=1)


def _state_id() -> str:
    return f"report_state:{require_tenant()}"


def init_markers(today: Optional[date] = None) -> None:
    """Al activar los reportes automáticos no se envía lo ya pasado: el primero llega al cerrar el siguiente periodo."""
    today = today or date.today()
    doc = get_db().settings.find_one({"_id": _state_id()}) or {}
    biz = business_service.get_business()
    sets = {}
    if biz["report_weekly"] and not doc.get("weekly_last"):
        sets["weekly_last"] = _prev_week_start(today).isoformat()
    if biz["report_monthly"] and not doc.get("monthly_last"):
        sets["monthly_last"] = _prev_month_start(today).isoformat()
    if sets:
        get_db().settings.update_one({"_id": _state_id()}, {"$set": sets}, upsert=True)


def send_report(period: str, ref: Optional[str] = None, to: Optional[str] = None) -> str:
    """Genera el reporte del negocio actual y lo manda a su correo. Devuelve el correo de destino."""
    if not email_service.configured():
        raise RuntimeError("El envío de correos no está activado en el servidor. Descarga el PDF o compártelo por WhatsApp.")
    biz = business_service.get_business()
    to = to or biz["email"]
    if not to:
        raise RuntimeError("Primero guarda tu correo en Ajustes del negocio.")
    r = report_service.get_report(period, ref)
    email_service.send(to, f"{biz['name']}: reporte {r['label']}", report_service.report_text(r).replace("*", "") +
                       "\n\nEl PDF con el detalle va adjunto.", report_service.report_pdf(r), f"reporte_{r['start']}_{r['end']}.pdf")
    return to


def run_due_reports(today: Optional[date] = None) -> dict:
    """Recorre los negocios con reportes automáticos y manda los que toquen. Seguro de ejecutar varias veces al día."""
    today = today or date.today()
    sent, errors = [], []
    raw = get_raw_db()
    for doc in raw.settings.find({"_id": {"$regex": "^business:"}, "email": {"$ne": ""}}):
        if not (doc.get("report_weekly") or doc.get("report_monthly")):
            continue
        code = doc["_id"].split(":", 1)[1]
        marker = current_tenant.set(code)
        try:
            if not license_service.get_status()["active"]:
                continue
            init_markers(today)
            state = get_db().settings.find_one({"_id": _state_id()}) or {}
            jobs = []
            if doc.get("report_weekly") and state.get("weekly_last") != _prev_week_start(today).isoformat():
                jobs.append(("week", "weekly_last", _prev_week_start(today)))
            if doc.get("report_monthly") and state.get("monthly_last") != _prev_month_start(today).isoformat():
                jobs.append(("month", "monthly_last", _prev_month_start(today)))
            for period, key, start in jobs:
                try:
                    send_report(period, start.isoformat())
                    get_db().settings.update_one({"_id": _state_id()}, {"$set": {key: start.isoformat()}}, upsert=True)
                    sent.append({"tenant": code, "period": period})
                except Exception as error:  # un cliente con problemas no frena a los demás
                    errors.append({"tenant": code, "period": period, "error": str(error)})
        finally:
            current_tenant.reset(marker)
    return {"sent": sent, "errors": errors}


def start_scheduler() -> None:
    """Respaldo interno: revisa cada hora. En Render gratis el servidor duerme, por eso también existe el endpoint para un cron externo."""
    def loop():
        time.sleep(90)
        while True:
            try:
                if email_service.configured():
                    run_due_reports()
            except Exception as error:
                log.warning("Fallo en reportes automáticos: %s", error)
            time.sleep(3600)
    threading.Thread(target=loop, daemon=True, name="report-scheduler").start()
