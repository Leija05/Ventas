"""Servicio de Punto de Venta multi-producto y control de caja (turnos / corte de caja)."""
import secrets
from typing import Any, Dict, List, Optional

from fastapi import HTTPException

from ..core.database import get_db, get_next_sequence
from ..core.time_utils import now_iso, today_iso
from .business_service import get_business
from .ticket_token_service import generate_ticket_token


class PosService:
    @staticmethod
    def _folio(prefix_override: Optional[str] = None) -> str:
        biz = get_business()
        prefix = prefix_override or biz.get("folio_prefix") or "MP"
        suffix = secrets.token_hex(2).upper()
        return f"#{prefix}-{suffix}"

    @staticmethod
    def checkout(payload: Dict[str, Any], user: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        db = get_db()
        items_in = payload.get("items") or []
        if not items_in:
            raise HTTPException(status_code=400, detail="Agrega al menos un producto para cobrar.")

        tz = get_business().get("timezone")
        sale_date = payload.get("sale_date") or today_iso(tz)
        now_str = now_iso(tz)
        customer_name = (payload.get("customer_name") or "Cliente Mostrador").strip() or "Cliente Mostrador"
        payment_method = (payload.get("payment_method") or "Efectivo").strip()
        notes = (payload.get("notes") or "").strip()
        promo_id = payload.get("promotion_id")
        promo_name = payload.get("promotion_name")
        discount_total = max(0.0, round(float(payload.get("discount_amount") or 0.0), 2))
        amount_tendered = float(payload.get("amount_tendered") or 0.0)

        resolved_items: List[Dict[str, Any]] = []
        raw_subtotal = 0.0
        total_cost = 0.0

        for it in items_in:
            pid = int(it["product_id"])
            qty = int(it["quantity"])
            if qty <= 0:
                continue
            prod = db.cookie_products.find_one({"id": pid})
            if not prod:
                raise HTTPException(status_code=404, detail=f"Producto #{pid} no encontrado.")
            custom_price = it.get("unit_price")
            unit_price = float(custom_price) if (custom_price is not None and float(custom_price) > 0) else float(prod["sale_price"])
            unit_cost = float(prod.get("recipe_cost", 0.0))
            sub = round(unit_price * qty, 2)
            cost_sub = round(unit_cost * qty, 2)
            raw_subtotal += sub
            total_cost += cost_sub
            resolved_items.append({
                "product": prod,
                "product_id": pid,
                "product_name": prod["name"],
                "quantity": qty,
                "unit_price": unit_price,
                "unit_cost": unit_cost,
                "subtotal": sub,
                "cost_subtotal": cost_sub,
            })

        if not resolved_items:
            raise HTTPException(status_code=400, detail="Las cantidades deben ser mayores a 0.")

        raw_subtotal = round(raw_subtotal, 2)
        total_cost = round(total_cost, 2)
        discount_total = min(discount_total, raw_subtotal)
        final_total = max(0.0, round(raw_subtotal - discount_total, 2))
        net_profit = round(final_total - total_cost, 2)
        change_due = round(max(0.0, amount_tendered - final_total), 2) if (payment_method.lower() == "efectivo" and amount_tendered > 0) else 0.0

        ticket_id = get_next_sequence("sale_tickets")
        ticket_token = generate_ticket_token()
        folio = PosService._folio()

        # Registrar ticket maestro
        ticket_doc = {
            "id": ticket_id,
            "folio": folio,
            "ticket_token": ticket_token,
            "sale_date": sale_date,
            "customer_name": customer_name,
            "payment_method": payment_method,
            "amount_tendered": round(amount_tendered, 2),
            "change_due": change_due,
            "items": [
                {
                    "product_id": r["product_id"],
                    "product_name": r["product_name"],
                    "quantity": r["quantity"],
                    "unit_price": r["unit_price"],
                    "unit_cost": r["unit_cost"],
                    "subtotal": r["subtotal"],
                }
                for r in resolved_items
            ],
            "raw_subtotal": raw_subtotal,
            "discount_amount": discount_total,
            "promotion_id": promo_id,
            "promotion_name": promo_name,
            "total_amount": final_total,
            "total_cost": total_cost,
            "net_profit": net_profit,
            "notes": notes,
            "cashier": (user or {}).get("username", "system"),
            "created_at": now_str,
        }
        db.sale_tickets.insert_one(ticket_doc)
        ticket_doc.pop("_id", None)

        # Registrar cada renglón en cookie_sales con descuento prorrateado para mantener compatibilidad total con analíticas
        created_sales: List[Dict[str, Any]] = []
        remaining_discount = discount_total
        for idx, r in enumerate(resolved_items):
            if raw_subtotal > 0 and discount_total > 0:
                if idx == len(resolved_items) - 1:
                    item_disc = round(remaining_discount, 2)
                else:
                    item_disc = round((r["subtotal"] / raw_subtotal) * discount_total, 2)
                    remaining_discount = round(remaining_discount - item_disc, 2)
            else:
                item_disc = 0.0

            item_rev = max(0.0, round(r["subtotal"] - item_disc, 2))
            item_profit = round(item_rev - r["cost_subtotal"], 2)
            sale_id = get_next_sequence("cookie_sales")
            sale_doc = {
                "id": sale_id,
                "sale_ticket_id": ticket_id,
                "folio": folio,
                "cookie_id": r["product_id"],
                "cookie_name": r["product_name"],
                "quantity": r["quantity"],
                "unit_price": r["unit_price"],
                "unit_cost": r["unit_cost"],
                "total_revenue": item_rev,
                "total_cost": r["cost_subtotal"],
                "net_profit": item_profit,
                "sale_date": sale_date,
                "customer_name": customer_name,
                "payment_method": payment_method,
                "notes": notes or f"Ticket {folio}",
                "promotion_id": promo_id,
                "promotion_name": promo_name,
                "discount_amount": item_disc,
                "ticket_token": ticket_token,
                "created_at": now_str,
            }
            db.cookie_sales.insert_one(sale_doc)
            sale_doc.pop("_id", None)
            created_sales.append(sale_doc)

            # Descontar stock en vitrina
            current_vitrina = float(r["product"].get("stock_vitrina", 0.0))
            new_vitrina = max(0.0, current_vitrina - r["quantity"])
            db.cookie_products.update_one({"id": r["product_id"]}, {"$set": {"stock_vitrina": new_vitrina}})

        ticket_doc["sales"] = created_sales
        return ticket_doc

    @staticmethod
    def _compute_shift_metrics(shift: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        opened_at = shift["opened_at"]
        closed_at = shift.get("closed_at") or now_iso(get_business().get("timezone"))

        # Ventas ocurridas dentro de la ventana del turno
        sales_cursor = db.cookie_sales.find(
            {"created_at": {"$gte": opened_at, "$lte": closed_at}},
            {"_id": 0},
        )
        sales = list(sales_cursor)

        cash_sales = 0.0
        transfer_sales = 0.0
        card_sales = 0.0
        total_sales = 0.0
        total_profit = 0.0
        for s in sales:
            rev = float(s.get("total_revenue", 0.0))
            prof = float(s.get("net_profit", 0.0))
            method = str(s.get("payment_method", "Efectivo")).lower()
            total_sales += rev
            total_profit += prof
            if "efectivo" in method:
                cash_sales += rev
            elif "tarjeta" in method:
                card_sales += rev
            else:
                transfer_sales += rev

        # Gastos en efectivo dentro del turno
        expenses = list(
            db.expenses.find(
                {"created_at": {"$gte": opened_at, "$lte": closed_at}},
                {"_id": 0},
            )
        )
        cash_expenses = sum(
            float(e.get("amount", 0.0))
            for e in expenses
            if "efectivo" in str(e.get("payment_method", "")).lower()
        )

        movements = shift.get("movements", [])
        cash_in = sum(float(m.get("amount", 0.0)) for m in movements if m.get("type") == "in")
        cash_out = sum(float(m.get("amount", 0.0)) for m in movements if m.get("type") == "out")

        opening_cash = float(shift.get("opening_cash", 0.0))
        expected_cash = round(opening_cash + cash_sales + cash_in - cash_expenses - cash_out, 2)

        return {
            **{k: v for k, v in shift.items() if k != "_id"},
            "sales_count": len(sales),
            "total_sales": round(total_sales, 2),
            "total_profit": round(total_profit, 2),
            "cash_sales": round(cash_sales, 2),
            "transfer_sales": round(transfer_sales, 2),
            "card_sales": round(card_sales, 2),
            "cash_expenses": round(cash_expenses, 2),
            "cash_in": round(cash_in, 2),
            "cash_out": round(cash_out, 2),
            "expected_cash": expected_cash,
        }

    @staticmethod
    def get_current_shift() -> Optional[Dict[str, Any]]:
        shift = get_db().cash_shifts.find_one({"status": "open"}, {"_id": 0})
        if not shift:
            return None
        return PosService._compute_shift_metrics(shift)

    @staticmethod
    def open_shift(opening_cash: float, notes: str = "", user: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        db = get_db()
        if db.cash_shifts.find_one({"status": "open"}):
            raise HTTPException(status_code=400, detail="Ya existe una caja abierta. Ciérrala antes de abrir un nuevo turno.")
        tz = get_business().get("timezone")
        shift_id = get_next_sequence("cash_shifts")
        doc = {
            "id": shift_id,
            "status": "open",
            "opening_cash": round(max(0.0, float(opening_cash)), 2),
            "opened_at": now_iso(tz),
            "opened_by": (user or {}).get("username", "system"),
            "closed_at": None,
            "closed_by": None,
            "counted_cash": None,
            "expected_cash": None,
            "difference": None,
            "movements": [],
            "notes": notes.strip(),
        }
        db.cash_shifts.insert_one(doc)
        doc.pop("_id", None)
        return PosService._compute_shift_metrics(doc)

    @staticmethod
    def add_movement(mov_type: str, amount: float, reason: str, user: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        if mov_type not in ("in", "out"):
            raise HTTPException(status_code=400, detail="Tipo de movimiento inválido (usa 'in' o 'out').")
        if amount <= 0:
            raise HTTPException(status_code=400, detail="El monto debe ser mayor a 0.")
        db = get_db()
        shift = db.cash_shifts.find_one({"status": "open"})
        if not shift:
            raise HTTPException(status_code=400, detail="No hay ninguna caja abierta.")
        tz = get_business().get("timezone")
        movement = {
            "type": mov_type,
            "amount": round(float(amount), 2),
            "reason": reason.strip() or ("Entrada de efectivo" if mov_type == "in" else "Retiro de caja"),
            "by": (user or {}).get("username", "system"),
            "at": now_iso(tz),
        }
        db.cash_shifts.update_one({"id": shift["id"]}, {"$push": {"movements": movement}})
        updated = db.cash_shifts.find_one({"id": shift["id"]}, {"_id": 0})
        return PosService._compute_shift_metrics(updated)

    @staticmethod
    def close_shift(counted_cash: float, notes: str = "", user: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        db = get_db()
        shift = db.cash_shifts.find_one({"status": "open"})
        if not shift:
            raise HTTPException(status_code=400, detail="No hay ninguna caja abierta para cerrar.")
        tz = get_business().get("timezone")
        closed_at = now_iso(tz)
        shift["closed_at"] = closed_at
        metrics = PosService._compute_shift_metrics(shift)
        counted = round(max(0.0, float(counted_cash)), 2)
        expected = float(metrics["expected_cash"])
        diff = round(counted - expected, 2)

        update_fields = {
            "status": "closed",
            "closed_at": closed_at,
            "closed_by": (user or {}).get("username", "system"),
            "counted_cash": counted,
            "expected_cash": expected,
            "difference": diff,
            "total_sales": metrics["total_sales"],
            "total_profit": metrics["total_profit"],
            "cash_sales": metrics["cash_sales"],
            "transfer_sales": metrics["transfer_sales"],
            "card_sales": metrics["card_sales"],
            "cash_expenses": metrics["cash_expenses"],
            "sales_count": metrics["sales_count"],
            "close_notes": notes.strip(),
        }
        db.cash_shifts.update_one({"id": shift["id"]}, {"$set": update_fields})
        updated = db.cash_shifts.find_one({"id": shift["id"]}, {"_id": 0})
        return {**metrics, **updated}

    @staticmethod
    def list_shifts(limit: int = 20) -> List[Dict[str, Any]]:
        shifts = list(get_db().cash_shifts.find({}, {"_id": 0}).sort("id", -1).limit(limit))
        result = []
        for s in shifts:
            if s.get("status") == "open":
                result.append(PosService._compute_shift_metrics(s))
            else:
                result.append(s)
        return result
