import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
SUPPLIERS_FILE = DATA_DIR / "suppliers.json"
ENRICHMENT_FILE = DATA_DIR / "enrichment.json"
DB_FILE = Path(os.environ.get("SUPPLIERS_DB", DATA_DIR / "suppliers.db"))
FRONTEND_DIR = BASE_DIR.parent / "frontend"

SUPPLIER_FIELDS = (
    "id", "name", "category", "products", "city", "region", "website",
    "phone", "email", "address", "source", "min_order", "delivery",
    "certificates", "price", "price_list", "notes",
)

JSON_FIELDS = ("price_list",)

CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]

APP_TITLE = "Поиск поставщиков продуктов питания — Екатеринбург и Свердловская область"
APP_VERSION = "0.1.0"
