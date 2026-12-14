"""Pruebas automatizadas del backend MiPuesto API (servicios, seguridad, licencias, POS y caja)."""
import base64
import copy
import json
import re
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import HTTPException

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


class FakeInsertResult:
    def __init__(self, inserted_id):
        self.inserted_id = inserted_id


class FakeUpdateResult:
    def __init__(self, matched_count: int):
        self.matched_count = matched_count


class FakeDeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count


def _match_filter(doc: dict, filt: dict) -> bool:
    for k, v in (filt or {}).items():
        if k == "$or":
            if not any(_match_filter(doc, sub) for sub in v):
                return False
            continue
        val = doc.get(k)
        if isinstance(v, dict):
            for op, arg in v.items():
                if op == "$in":
                    if val not in arg:
                        return False
                elif op == "$ne":
                    if val == arg:
                        return False
                elif op == "$gte":
                    if val is None or val < arg:
                        return False
                elif op == "$lte":
                    if val is None or val > arg:
                        return False
                elif op == "$regex":
                    flags = re.IGNORECASE if "i" in v.get("$options", "") else 0
                    if not re.search(arg, str(val or ""), flags):
                        return False
                elif op == "$options":
                    continue
        else:
            if val != v:
                return False
    return True


class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, key_or_list, direction=1):
        if isinstance(key_or_list, list):
            for field, d in reversed(key_or_list):
                self._docs.sort(key=lambda x: str(x.get(field, "")), reverse=(d < 0))
        else:
            self._docs.sort(key=lambda x: x.get(key_or_list, 0), reverse=(direction < 0))
        return self

    def limit(self, n: int):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    def __init__(self):
        self.docs: list[dict] = []

    def create_index(self, *args, **kwargs):
        return "idx"

    def find(self, filt=None, proj=None):
        matched = [copy.deepcopy(d) for d in self.docs if _match_filter(d, filt or {})]
        if proj and proj.get("_id") == 0:
            for d in matched:
                d.pop("_id", None)
        return FakeCursor(matched)

    def find_one(self, filt=None, proj=None, sort=None):
        rows = list(self.find(filt, proj))
        if sort:
            for field, d in reversed(sort):
                rows.sort(key=lambda x: x.get(field, 0), reverse=(d < 0))
        return rows[0] if rows else None

    def count_documents(self, filt=None):
        return sum(1 for d in self.docs if _match_filter(d, filt or {}))

    def insert_one(self, doc: dict):
        stored = copy.deepcopy(doc)
        stored.setdefault("_id", len(self.docs) + 1)
        self.docs.append(stored)
        return FakeInsertResult(stored["_id"])

    def update_one(self, filt: dict, update: dict, upsert: bool = False):
        target = next((d for d in self.docs if _match_filter(d, filt)), None)
        if target is None:
            if not upsert:
                return FakeUpdateResult(0)
            target = dict(filt)
            if "$setOnInsert" in update:
                target.update(copy.deepcopy(update["$setOnInsert"]))
            if "$set" in update:
                target.update(copy.deepcopy(update["$set"]))
            if "$inc" in update:
                for k, v in update["$inc"].items():
                    target[k] = target.get(k, 0) + v
            self.docs.append(target)
            return FakeUpdateResult(1)

        if "$set" in update:
            target.update(copy.deepcopy(update["$set"]))
        if "$inc" in update:
            for k, v in update["$inc"].items():
                target[k] = target.get(k, 0) + v
        if "$push" in update:
            for k, v in update["$push"].items():
                target.setdefault(k, []).append(copy.deepcopy(v))
        return FakeUpdateResult(1)

    def find_one_and_update(self, filt: dict, update: dict, upsert: bool = False, return_document=None):
        self.update_one(filt, update, upsert=upsert)
        return self.find_one(filt)

    def delete_one(self, filt: dict):
        for idx, d in enumerate(self.docs):
            if _match_filter(d, filt):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)

    def delete_many(self, filt: dict):
        before = len(self.docs)
        self.docs = [d for d in self.docs if not _match_filter(d, filt)]
        return FakeDeleteResult(before - len(self.docs))

    def aggregate(self, pipeline):
        return []


class FakeDB:
    def __init__(self):
        self._colls: dict[str, FakeCollection] = {}

    def __getitem__(self, name: str) -> FakeCollection:
        return self._colls.setdefault(name, FakeCollection())

    def __getattr__(self, name: str) -> FakeCollection:
        return self[name]


@pytest.fixture()
def test_env(monkeypatch):
    fake_db = FakeDB()
    private_key = Ed25519PrivateKey.generate()
    pub_b64 = base64.b64encode(
        private_key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    ).decode()

    from app.core import database, public_key as pub_mod, rate_limit
    from app.services import (
        analytics_service,
        auth_service,
        business_service,
        cookie_service,
        customer_service,
        expense_service,
        license_service,
        order_service,
        pos_service,
    )
    from app.api.routers import (
        auth as auth_router,
        business as business_router,
        pos as pos_router,
        public_orders as public_orders_router,
    )

    monkeypatch.setattr(database, "get_db", lambda: fake_db)
    for mod in (
        license_service,
        auth_service,
        business_service,
        cookie_service,
        order_service,
        customer_service,
        expense_service,
        analytics_service,
        pos_service,
        auth_router,
        business_router,
        public_orders_router,
        pos_router,
    ):
        if hasattr(mod, "get_db"):
            monkeypatch.setattr(mod, "get_db", lambda: fake_db)

    monkeypatch.setattr(pub_mod, "PUBLIC_KEY_B64", pub_b64)
    license_service._cache.update(at=0.0, doc=None)
    rate_limit.auth_limiter.reset()
    rate_limit.public_order_limiter.reset()
    rate_limit.license_limiter.reset()

    def fake_request(ip: str = "127.0.0.1", auth_header: str = ""):
        headers = {}
        if auth_header:
            headers["authorization"] = auth_header
        return SimpleNamespace(headers=headers, client=SimpleNamespace(host=ip))

    def sign_token(install_code: str, plan: str = "anual") -> str:
        def b64u(raw: bytes) -> str:
            return base64.urlsafe_b64encode(raw).decode().rstrip("=")

        payload = {
            "id": "test01",
            "cliente": "Tacos Test",
            "codigo": install_code,
            "plan": plan,
            "emitido": "2026-12-01",
            "vence": None,
        }
        msg = "MP1." + b64u(json.dumps(payload, separators=(",", ":")).encode())
        sig = b64u(private_key.sign(msg.encode()))
        return f"{msg}.{sig}"

    return fake_db, fake_request, sign_token


def test_app_routes_and_license_checkout_flow(test_env):
    from app.main import app, OPEN_PATHS
    from app.api.routers import business as business_router
    from app.services import license_service

    _db, fake_request, sign_token = test_env

    assert app.title == "MiPuesto API"
    assert "/api/public/seller-info" in OPEN_PATHS
    assert "/api/public/license-orders" in OPEN_PATHS

    seller = business_router.get_seller_info()
    install_code = seller["current_install_code"]
    assert len(install_code) == 19
    assert not license_service.get_status()["active"]

    order_payload = business_router.LicenseOrderCreate(
        plan="anual",
        business_name="Taqueria Sol",
        contact_name="Luis",
        contact_phone="8112345678",
        install_code=install_code,
        payment_method="Transferencia SPEI",
    )
    created = business_router.create_license_order(order_payload, fake_request())
    assert created["folio"].startswith("#LIC-")
    assert install_code in created["whatsapp_message"]

    # Token signed for a different install code is rejected
    with pytest.raises(ValueError):
        license_service.activate(sign_token("FFFF-FFFF-FFFF-FFFF"))

    # Valid token activates system
    status = license_service.activate(sign_token(install_code))
    assert status["active"] is True


def test_auth_rbac_pos_checkout_and_cash_shift(test_env):
    from app.api.routers import auth as auth_router
    from app.models.schemas import CookieProductCreate, IngredientCreate
    from app.services import auth_service, cookie_service, pos_service

    _db, fake_request, _sign = test_env

    # Initial admin setup
    setup_res = auth_router.setup_admin(
        auth_router.SetupRequest(
            username="dueno",
            password="password123",
            full_name="Carlos Dueño",
            pin="9999",
            business_name="Tacos Carlos",
            business_mode="fast_food",
        ),
        fake_request(),
    )
    admin_token = setup_res["access_token"]
    admin_user = auth_service.get_current_user(fake_request(auth_header=f"Bearer {admin_token}"))
    assert admin_user["role"] == "admin"

    # Unauthenticated request is rejected
    with pytest.raises(HTTPException) as unauth_exc:
        auth_service.get_current_user(fake_request())
    assert unauth_exc.value.status_code == 401

    # Admin creates cashier with PIN and verifies RBAC check
    cashier = auth_service.create_user("caja1", "password123", "Ana Caja", "cashier", pin="1234")
    pin_login = auth_router.pin_login(auth_router.PinLoginRequest(pin="1234"), fake_request())
    cashier_user = auth_service.get_current_user(fake_request(auth_header=f"Bearer {pin_login['access_token']}"))
    assert cashier_user["id"] == cashier["id"]

    admin_guard = auth_service.require_roles("admin")
    with pytest.raises(HTTPException) as forbidden_exc:
        admin_guard(cashier_user)
    assert forbidden_exc.value.status_code == 403

    # Create ingredient & unit-recipe product, verify capacity respects is_unit_recipe=True
    cookie_service.CookieService.create_ingredient(
        IngredientCreate(name="Tortilla", unit="pza", package_cost=20.0, package_quantity=20.0, stock_quantity=50.0)
    )
    prod = cookie_service.CookieService.create_cookie(
        CookieProductCreate(
            name="Taco Pastor",
            sale_price=25.0,
            batch_yield=10,
            is_unit_recipe=True,
            ingredients=[{"name": "Tortilla", "quantity": 2.0, "unit": "pza", "cost": 2.0}],
            packaging_cost=1.0,
        )
    )
    cap = cookie_service.CookieService.calculate_production_capacity()
    assert cap["capacities"][0]["max_producible_units"] == 25

    # Open shift, checkout multi-item with discount + change, close shift
    shift = pos_service.PosService.open_shift(500.0, user=cashier_user)
    assert shift["status"] == "open"

    ticket = pos_service.PosService.checkout(
        {
            "items": [{"product_id": prod["id"], "quantity": 4}],
            "payment_method": "Efectivo",
            "amount_tendered": 200.0,
            "discount_amount": 10.0,
        },
        user=cashier_user,
    )
    assert ticket["total_amount"] == 90.0
    assert ticket["change_due"] == 110.0

    closed = pos_service.PosService.close_shift(590.0, user=cashier_user)
    assert closed["expected_cash"] == 590.0
    assert closed["difference"] == 0.0
