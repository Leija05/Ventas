"""Reportes por periodo (día, semana, mes o rango) con comparación contra el periodo anterior."""
from datetime import date, datetime, timedelta
from io import BytesIO
from typing import Any, Dict, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from ..core.database import get_db
from . import business_service

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]


class ReportError(ValueError):
    pass


def _d(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ReportError("Fecha no válida (usa AAAA-MM-DD).")


def _fmt(d: date) -> str:
    return f"{d.day} {MESES[d.month - 1][:3]} {d.year}"


def period_range(period: str, ref: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None):
    """Devuelve (inicio, fin, rango_anterior_inicio, rango_anterior_fin, etiqueta)."""
    today = date.today()
    base = _d(ref) if ref else today
    if period == "day":
        s = e = base
        ps = pe = base - timedelta(days=1)
        label = _fmt(base)
    elif period == "week":
        s = base - timedelta(days=base.weekday())
        e = s + timedelta(days=6)
        ps, pe = s - timedelta(days=7), s - timedelta(days=1)
        label = f"Semana del {s.day} al {_fmt(e)}"
    elif period == "month":
        s = base.replace(day=1)
        e = (s.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
        pe = s - timedelta(days=1)
        ps = pe.replace(day=1)
        label = f"{MESES[s.month - 1].capitalize()} {s.year}"
    elif period == "custom":
        if not start or not end:
            raise ReportError("Indica fecha de inicio y fin.")
        s, e = _d(start), _d(end)
        if e < s or (e - s).days > 366:
            raise ReportError("El rango debe ser de máximo 1 año y con fin posterior al inicio.")
        span = (e - s).days + 1
        pe = s - timedelta(days=1)
        ps = pe - timedelta(days=span - 1)
        label = f"{_fmt(s)} – {_fmt(e)}"
    else:
        raise ReportError("Periodo no válido (day, week, month o custom).")
    return s, e, ps, pe, label


def _totals(db, s: date, e: date) -> Dict[str, Any]:
    q = {"$gte": s.isoformat(), "$lte": e.isoformat()}
    sales = list(db.cookie_sales.find({"sale_date": q}, {"_id": 0}))
    expenses = list(db.expenses.find({"date": q}, {"_id": 0}))
    revenue = round(sum(float(x.get("total_revenue", 0)) for x in sales), 2)
    cost = round(sum(float(x.get("total_cost", 0)) for x in sales), 2)
    profit = round(sum(float(x.get("net_profit", 0)) for x in sales), 2)
    exp_total = round(sum(float(x.get("amount", 0)) for x in expenses), 2)
    return {
        "sales": sales, "expenses": expenses,
        "totals": {"revenue": revenue, "cost": cost, "profit": profit,
                   "margin_pct": round(profit / revenue * 100, 1) if revenue else 0.0,
                   "sales_count": len(sales), "units": sum(int(x.get("quantity", 0)) for x in sales),
                   "avg_ticket": round(revenue / len(sales), 2) if sales else 0.0,
                   "expenses": exp_total, "net_balance": round(revenue - exp_total, 2)},
    }


def _pct(now: float, before: float) -> Optional[float]:
    if not before:
        return None if not now else 100.0
    return round((now - before) / before * 100, 1)


def get_report(period: str = "week", ref: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None) -> Dict[str, Any]:
    s, e, ps, pe, label = period_range(period, ref, start, end)
    db = get_db()
    cur, prev = _totals(db, s, e), _totals(db, ps, pe)
    t, p = cur["totals"], prev["totals"]

    days = (e - s).days + 1
    by_day = {(s + timedelta(days=i)).isoformat(): {"revenue": 0.0, "profit": 0.0, "sales": 0} for i in range(days)}
    prods: Dict[str, Dict[str, Any]] = {}
    pays: Dict[str, Dict[str, Any]] = {}
    custs: Dict[str, Dict[str, Any]] = {}
    for x in cur["sales"]:
        rev, prof = float(x.get("total_revenue", 0)), float(x.get("net_profit", 0))
        day = by_day.get(x.get("sale_date"))
        if day:
            day["revenue"] += rev; day["profit"] += prof; day["sales"] += 1
        pr = prods.setdefault(x.get("cookie_name", "Producto"), {"name": x.get("cookie_name", "Producto"), "quantity": 0, "revenue": 0.0, "profit": 0.0})
        pr["quantity"] += int(x.get("quantity", 0)); pr["revenue"] += rev; pr["profit"] += prof
        m = str(x.get("payment_method") or "Efectivo")
        py = pays.setdefault(m, {"method": m, "total": 0.0, "count": 0}); py["total"] += rev; py["count"] += 1
        c = str(x.get("customer_name") or "")
        if c and "mostrador" not in c.lower():
            cu = custs.setdefault(c, {"name": c, "total": 0.0, "count": 0}); cu["total"] += rev; cu["count"] += 1
    cats: Dict[str, float] = {}
    for x in cur["expenses"]:
        cats[x.get("category") or "Otros"] = cats.get(x.get("category") or "Otros", 0) + float(x.get("amount", 0))

    series = [{"date": k, "label": f"{DIAS[date.fromisoformat(k).weekday()]} {date.fromisoformat(k).day}",
               "revenue": round(v["revenue"], 2), "profit": round(v["profit"], 2), "sales": v["sales"]} for k, v in by_day.items()]
    best = max(series, key=lambda d: d["revenue"]) if any(d["revenue"] for d in series) else None
    r2 = lambda lst: [{k: (round(v, 2) if isinstance(v, float) else v) for k, v in row.items()} for row in lst]
    biz = business_service.get_business()
    return {
        "period": period, "label": label, "start": s.isoformat(), "end": e.isoformat(),
        "previous": {"start": ps.isoformat(), "end": pe.isoformat(), "totals": p},
        "totals": t,
        "change": {"revenue_pct": _pct(t["revenue"], p["revenue"]), "profit_pct": _pct(t["profit"], p["profit"]),
                   "sales_pct": _pct(t["sales_count"], p["sales_count"]), "expenses_pct": _pct(t["expenses"], p["expenses"])},
        "series": series, "best_day": best,
        "top_products": r2(sorted(prods.values(), key=lambda x: (-x["quantity"], -x["revenue"]))[:10]),
        "payment_methods": r2(sorted(pays.values(), key=lambda x: -x["total"])),
        "expenses_by_category": r2(sorted(({"category": k, "total": v} for k, v in cats.items()), key=lambda x: -x["total"])),
        "top_customers": r2(sorted(custs.values(), key=lambda x: -x["total"])[:5]),
        "business": {"name": biz["name"], "phone": biz["phone"]},
    }


def _m(n: float) -> str:
    return f"${n:,.2f}"


def _arrow(pct: Optional[float]) -> str:
    if pct is None:
        return ""
    return f" ({'▲' if pct >= 0 else '▼'} {abs(pct):.0f}% vs anterior)"


def report_text(r: Dict[str, Any]) -> str:
    t, c = r["totals"], r["change"]
    lines = [f"📊 *{r['business']['name']}* — Reporte {r['label']}", "",
             f"💰 Ventas: {_m(t['revenue'])}{_arrow(c['revenue_pct'])}",
             f"📈 Ganancia: {_m(t['profit'])} ({t['margin_pct']}%){_arrow(c['profit_pct'])}",
             f"🧾 {t['sales_count']} ventas · {t['units']} piezas · ticket promedio {_m(t['avg_ticket'])}",
             f"💸 Gastos: {_m(t['expenses'])}", f"✅ Balance: {_m(t['net_balance'])}"]
    if r["best_day"]:
        lines.append(f"⭐ Mejor día: {r['best_day']['label']} ({_m(r['best_day']['revenue'])})")
    if r["top_products"]:
        lines += ["", "🏆 Más vendidos:"] + [f"{i}. {x['name']} — {x['quantity']} pzas ({_m(x['revenue'])})" for i, x in enumerate(r["top_products"][:5], 1)]
    if r["payment_methods"]:
        lines += ["", "💳 Cobros: " + ", ".join(f"{x['method']} {_m(x['total'])}" for x in r["payment_methods"])]
    if not t["sales_count"]:
        lines += ["", "Sin ventas registradas en este periodo."]
    return "\n".join(lines)


def report_pdf(r: Dict[str, Any]) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm,
                            title=f"Reporte {r['label']}")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontSize=20, textColor=colors.HexColor("#0F172A"), alignment=0, spaceAfter=2)
    sub = ParagraphStyle("sub", parent=ss["Normal"], fontSize=10, textColor=colors.HexColor("#64748B"), spaceAfter=10)
    h2 = ParagraphStyle("h2", parent=ss["Heading3"], fontSize=11, textColor=colors.HexColor("#0F172A"), spaceBefore=12, spaceAfter=4)
    t, c = r["totals"], r["change"]

    def grid(data, widths, header=True):
        tb = Table(data, colWidths=widths, repeatRows=1 if header else 0)
        style = [("FONTSIZE", (0, 0), (-1, -1), 9), ("ROWBACKGROUNDS", (0, 1 if header else 0), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                 ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#E2E8F0")), ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]
        if header:
            style += [("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F97316")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white), ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold")]
        tb.setStyle(TableStyle(style))
        return tb

    story = [Paragraph(r["business"]["name"], h1), Paragraph(f"Reporte {r['label']}", sub)]
    kpi = [["Ventas", "Ganancia", "Gastos", "Balance"],
           [_m(t["revenue"]), _m(t["profit"]), _m(t["expenses"]), _m(t["net_balance"])],
           [_arrow(c["revenue_pct"]).strip(" ()") or "—", f"Margen {t['margin_pct']}%", _arrow(c["expenses_pct"]).strip(" ()") or "—", f"{t['sales_count']} ventas"]]
    story.append(grid(kpi, [43 * mm] * 4))
    story.append(Paragraph(f"{t['units']} piezas vendidas · ticket promedio {_m(t['avg_ticket'])}", sub))
    story.append(Paragraph("Ventas por día", h2))
    story.append(grid([["Día", "Ventas", "Ingresos", "Ganancia"]] + [[d["label"], d["sales"], _m(d["revenue"]), _m(d["profit"])] for d in r["series"][:62]], [50 * mm, 30 * mm, 47 * mm, 47 * mm]))
    if r["top_products"]:
        story.append(Paragraph("Productos más vendidos", h2))
        story.append(grid([["Producto", "Piezas", "Ingresos", "Ganancia"]] + [[x["name"][:38], x["quantity"], _m(x["revenue"]), _m(x["profit"])] for x in r["top_products"]], [70 * mm, 25 * mm, 40 * mm, 39 * mm]))
    if r["payment_methods"]:
        story.append(Paragraph("Formas de pago", h2))
        story.append(grid([["Método", "Ventas", "Total"]] + [[x["method"], x["count"], _m(x["total"])] for x in r["payment_methods"]], [70 * mm, 40 * mm, 64 * mm]))
    if r["expenses_by_category"]:
        story.append(Paragraph("Gastos por categoría", h2))
        story.append(grid([["Categoría", "Total"]] + [[x["category"], _m(x["total"])] for x in r["expenses_by_category"]], [110 * mm, 64 * mm]))
    if r["top_customers"]:
        story.append(Paragraph("Mejores clientes", h2))
        story.append(grid([["Cliente", "Compras", "Total"]] + [[x["name"][:40], x["count"], _m(x["total"])] for x in r["top_customers"]], [90 * mm, 30 * mm, 54 * mm]))
    story.append(Spacer(1, 8))
    story.append(Paragraph(f"Generado el {datetime.now().strftime('%d/%m/%Y %H:%M')}", sub))
    doc.build(story)
    return buf.getvalue()
