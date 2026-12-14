from typing import Optional
from pymongo import MongoClient, ReturnDocument
from pymongo.database import Database

from .config import MONGO_URL, MONGO_DB_NAME

_client: Optional[MongoClient] = None


def get_mongo_client() -> MongoClient:
    global _client
    if _client is None:
        _client = MongoClient(MONGO_URL)
    return _client


def get_db() -> Database:
    client = get_mongo_client()
    return client[MONGO_DB_NAME]


def get_next_sequence(name: str) -> int:
    """Genera un ID numérico autoincrementable compatible con el frontend y esquemas existentes."""
    db = get_db()
    ret = db.counters.find_one_and_update(
        {"_id": name},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(ret["seq"])


def sync_counter(name: str, current_max: int):
    """Asegura que el contador sea al menos current_max."""
    db = get_db()
    counter = db.counters.find_one({"_id": name})
    if not counter or counter.get("seq", 0) < current_max:
        db.counters.update_one(
            {"_id": name},
            {"$set": {"seq": current_max}},
            upsert=True,
        )


def init_db():
    """Inicializa colecciones e índices en MongoDB."""
    db = get_db()

    # Índices únicos por ID numérico para cada colección
    collections = [
        "expenses",
        "cookie_ingredients",
        "cookie_products",
        "cookie_sales",
        "receipt_scans",
        "orders",
        "promotions",
        "customers",
        "users",
        "cash_shifts",
        "sale_tickets",
    ]
    for coll_name in collections:
        db[coll_name].create_index("id", unique=True)

    # Índices de consulta y seguridad
    db.expenses.create_index([("date", -1), ("id", -1)])
    db.cookie_sales.create_index([("sale_date", -1), ("id", -1)])
    db.cookie_sales.create_index("order_id")
    db.cookie_sales.create_index("ticket_token", sparse=True)
    db.orders.create_index([("delivery_date", 1), ("status", 1)])
    db.orders.create_index("ticket_token", sparse=True)
    db.orders.create_index("folio", unique=True, sparse=True)
    db.users.create_index("username", unique=True)
    db.cash_shifts.create_index([("status", 1), ("opened_at", -1)])
    db.sale_tickets.create_index([("sale_date", -1), ("id", -1)])
    db.audit_logs.create_index([("created_at", -1)])

    print("[Mongo Init] Conexión establecida. Índices verificados.")

    # Sincronizar contadores a los valores máximos actuales
    for name in collections:
        last_doc = db[name].find_one(sort=[("id", -1)])
        max_id = int(last_doc["id"]) if last_doc and "id" in last_doc else 0
        sync_counter(name, max_id)
