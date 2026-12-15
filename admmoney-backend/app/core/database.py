from typing import Optional
from pymongo import MongoClient, ReturnDocument
from pymongo.database import Database

from .config import MONGO_URL, MONGO_DB_NAME
from .tenant import require_tenant

_client: Optional[MongoClient] = None

def get_mongo_client() -> MongoClient:
    global _client
    if _client is None:
        _client = MongoClient(MONGO_URL)
    return _client

# Colecciones compartidas (no se filtran por negocio). Todo lo demás queda aislado por negocio.
GLOBAL_COLLECTIONS = {"counters", "license_orders", "settings"}
# Colecciones donde _id es una clave fija (p. ej. "whatsapp"): se antepone el negocio para que no choquen.
NAMESPACED_ID = {"app_settings"}


def get_raw_db() -> Database:
    """Base de datos sin aislamiento: solo para tareas de administración y arranque."""
    return get_mongo_client()[MONGO_DB_NAME]


class TenantCollection:
    """Envuelve una colección: toda lectura/escritura queda limitada al negocio actual (falla cerrado)."""

    def __init__(self, coll, namespaced_id: bool = False):
        self._c = coll
        self._ns = namespaced_id

    def _tid(self) -> str:
        return require_tenant()

    def _f(self, flt=None):
        tenant = self._tid()
        flt = dict(flt or {})
        if self._ns and isinstance(flt.get("_id"), str):
            flt["_id"] = f"{tenant}:{flt['_id']}"
        flt["tenant"] = tenant
        return flt

    def _d(self, doc):
        tenant = self._tid()
        doc = doc
        doc["tenant"] = tenant
        if self._ns and isinstance(doc.get("_id"), str):
            doc["_id"] = f"{tenant}:{doc['_id']}"
        return doc

    def find(self, flt=None, *a, **k): return self._c.find(self._f(flt), *a, **k)
    def find_one(self, flt=None, *a, **k): return self._c.find_one(self._f(flt), *a, **k)
    def count_documents(self, flt=None, *a, **k): return self._c.count_documents(self._f(flt), *a, **k)
    def insert_one(self, doc, *a, **k): return self._c.insert_one(self._d(doc), *a, **k)
    def insert_many(self, docs, *a, **k): return self._c.insert_many([self._d(x) for x in docs], *a, **k)
    def update_one(self, flt, upd, *a, **k): return self._c.update_one(self._f(flt), upd, *a, **k)
    def update_many(self, flt, upd, *a, **k): return self._c.update_many(self._f(flt), upd, *a, **k)
    def delete_one(self, flt, *a, **k): return self._c.delete_one(self._f(flt), *a, **k)
    def delete_many(self, flt, *a, **k): return self._c.delete_many(self._f(flt), *a, **k)
    def replace_one(self, flt, doc, *a, **k): return self._c.replace_one(self._f(flt), self._d(doc), *a, **k)
    def find_one_and_update(self, flt, upd, *a, **k): return self._c.find_one_and_update(self._f(flt), upd, *a, **k)
    def distinct(self, key, flt=None, *a, **k): return self._c.distinct(key, self._f(flt), *a, **k)
    def aggregate(self, pipeline, *a, **k):
        for stage in pipeline:
            if "$lookup" in stage or "$unionWith" in stage or "$out" in stage or "$merge" in stage:
                raise RuntimeError("Etapa de agregación no permitida en modo multi-negocio.")
        return self._c.aggregate([{"$match": {"tenant": self._tid()}}, *pipeline], *a, **k)
    def create_index(self, *a, **k): return self._c.create_index(*a, **k)


class TenantDatabase:
    def __init__(self, db: Database):
        self._db = db

    def __getitem__(self, name):
        if name in GLOBAL_COLLECTIONS:
            return self._db[name]
        return TenantCollection(self._db[name], name in NAMESPACED_ID)

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return self[name]


def get_db() -> TenantDatabase:
    return TenantDatabase(get_raw_db())

def get_next_sequence(name: str) -> int:
    """
    Genera un ID numérico autoincrementable compatible con el frontend y esquemas existentes.
    """
    db = get_db()
    ret = db.counters.find_one_and_update(
        {"_id": name},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER
    )
    return int(ret["seq"])

def sync_counter(name: str, current_max: int):
    """
    Asegura que el contador sea al menos current_max.
    """
    db = get_raw_db()
    counter = db.counters.find_one({"_id": name})
    if not counter or counter.get("seq", 0) < current_max:
        db.counters.update_one(
            {"_id": name},
            {"$set": {"seq": current_max}},
            upsert=True
        )

def init_db():
    """
    Inicializa colecciones e índices en MongoDB Atlas.
    """
    db = get_raw_db()

    # Índices únicos por ID numérico para cada colección
    for coll_name in ["expenses", "cookie_ingredients", "cookie_products", "cookie_sales", "receipt_scans", "orders", "promotions"]:
        db[coll_name].create_index("id", unique=True)

    # Índice por fecha para optimizar consultas de gastos, ventas y pedidos
    db.expenses.create_index([("date", -1), ("id", -1)])
    db.cookie_sales.create_index([("sale_date", -1), ("id", -1)])
    db.orders.create_index([("delivery_date", 1), ("status", 1)])

    print("[Mongo Init] Conexión establecida. Índices verificados. MongoDB Atlas es la fuente de verdad.")

    # Sincronizar contadores a los valores máximos actuales
    for name, coll in [
        ("expenses", db.expenses),
        ("cookie_ingredients", db.cookie_ingredients),
        ("cookie_products", db.cookie_products),
        ("cookie_sales", db.cookie_sales),
        ("receipt_scans", db.receipt_scans),
        ("orders", db.orders),
        ("promotions", db.promotions),
    ]:
        last_doc = coll.find_one(sort=[("id", -1)])
        max_id = int(last_doc["id"]) if last_doc and "id" in last_doc else 0
        sync_counter(name, max_id)
