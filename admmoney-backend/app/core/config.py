import os
from pathlib import Path
from dotenv import load_dotenv

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")

UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# Server configuration
PORT = int(os.getenv("PORT", "8000"))
HOST = os.getenv("HOST", "0.0.0.0")
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "America/Mexico_City")
FOLIO_PREFIX = os.getenv("FOLIO_PREFIX", "MP")

# MongoDB configuration
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
MONGO_DB_NAME = os.getenv("MONGO_DB", "MiPuesto")

# Security / Auth configuration
AUTH_SECRET = os.getenv("AUTH_SECRET", "")
ACCESS_TOKEN_EXPIRE_HOURS = int(os.getenv("ACCESS_TOKEN_EXPIRE_HOURS", "24"))

# AI Vision & OCR Configuration
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
OCR_SPACE_API_KEY = os.getenv("OCR_SPACE_API_KEY", "")

# Seller / Commercial Checkout Configuration
SELLER_WHATSAPP = os.getenv("SELLER_WHATSAPP", "")
SELLER_NAME = os.getenv("SELLER_NAME", "MiPuesto Ventas")
SELLER_BANK_NAME = os.getenv("SELLER_BANK_NAME", "")
SELLER_BANK_CLABE = os.getenv("SELLER_BANK_CLABE", "")
SELLER_BANK_HOLDER = os.getenv("SELLER_BANK_HOLDER", "")
STRIPE_CHECKOUT_URL = os.getenv("STRIPE_CHECKOUT_URL", "")
MERCADOPAGO_CHECKOUT_URL = os.getenv("MERCADOPAGO_CHECKOUT_URL", "")

# CORS
_raw_cors = os.getenv("CORS_ORIGINS", "").strip()
if _raw_cors:
    CORS_ORIGINS = [o.strip() for o in _raw_cors.split(",") if o.strip()]
else:
    CORS_ORIGINS = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:19006",
    ]
