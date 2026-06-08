import re

CONTACT_FIELDS = ("phone", "email", "address")
DETAIL_FIELDS = ("min_order", "delivery", "certificates")
CORE_FIELDS = ("products", "city", "region", "website", "source")

PRICE_RE = re.compile(
    r"(?:от\s*)?\d[\d\s]*(?:[.,]\d+)?\s*(?:руб|р\.|₽)(?:[./]\s*(?:кг|шт|л|бут|упак|т))?",
    re.IGNORECASE,
)

CATEGORY_ALIASES = {
    "ингредиенты": "Ингредиенты и сырьё",
    "сырьё": "Ингредиенты и сырьё",
    "сырье": "Ингредиенты и сырьё",
    "мясо": "Мясо и птица",
    "птица": "Мясо и птица",
    "молоко": "Молочная продукция",
    "молочка": "Молочная продукция",
    "овощи": "Овощи, фрукты, бакалея",
    "фрукты": "Овощи, фрукты, бакалея",
    "бакалея": "Овощи, фрукты, бакалея",
    "напитки": "Напитки",
    "вода": "Напитки",
    "упаковка": "Упаковка",
    "тара": "Упаковка",
    "horeca": "HoReCa и дистрибуция",
    "хорека": "HoReCa и дистрибуция",
    "дистрибуция": "HoReCa и дистрибуция",
}

CANONICAL_CATEGORIES = set(CATEGORY_ALIASES.values())


def completeness(supplier: dict) -> int:
    fields = CORE_FIELDS + CONTACT_FIELDS + DETAIL_FIELDS
    filled = sum(1 for f in fields if supplier.get(f))
    return round(filled / len(fields) * 100)


def readiness_breakdown(supplier: dict) -> list:
    return [
        {"label": "Контакты (телефон, email, адрес)", "points": 30, "earned": bool(any(supplier.get(f) for f in CONTACT_FIELDS))},
        {"label": "Сайт", "points": 15, "earned": bool(supplier.get("website"))},
        {"label": "Доставка", "points": 15, "earned": bool(supplier.get("delivery"))},
        {"label": "Документы и сертификаты", "points": 15, "earned": bool(supplier.get("certificates"))},
        {"label": "Описание товаров", "points": 10, "earned": bool(supplier.get("products"))},
        {"label": "Ссылка на источник", "points": 10, "earned": bool(supplier.get("source"))},
        {"label": "Минимальный заказ", "points": 5, "earned": bool(supplier.get("min_order"))},
    ]


def readiness_score(supplier: dict) -> int:
    score = sum(item["points"] for item in readiness_breakdown(supplier) if item["earned"])
    return min(score, 100)


def normalize_category(raw: str) -> str:
    value = (raw or "").strip()
    if value in CANONICAL_CATEGORIES:
        return value
    low = value.lower()
    for alias, canonical in CATEGORY_ALIASES.items():
        if alias in low:
            return canonical
    return value


def extract_price(supplier: dict):
    explicit = supplier.get("price")
    if explicit:
        match = PRICE_RE.search(explicit)
        if match:
            return match.group(0).strip()
        return explicit
    for field in ("min_order", "products", "notes"):
        text = supplier.get(field)
        if text:
            match = PRICE_RE.search(text)
            if match:
                return match.group(0).strip()
    return None


def tags(supplier: dict) -> list:
    result = []
    if supplier.get("certificates"):
        result.append("Есть документы")
    if supplier.get("delivery"):
        result.append("Доставка")
    if supplier.get("min_order"):
        result.append("Указан минимальный заказ")
    if supplier.get("price"):
        result.append("Есть цены")
    region = (supplier.get("region") or "").lower()
    if "област" in region or "урал" in region:
        result.append("Работа по области")
    notes = (supplier.get("notes") or "").lower()
    products = (supplier.get("products") or "").lower()
    if "horeca" in notes or "horeca" in products or "общепит" in notes:
        result.append("HoReCa")
    if "опт" in products or "опт" in notes:
        result.append("Опт")
    return result


def recommendation(supplier: dict, score: int) -> str:
    if score >= 75:
        base = "Хороший кандидат для первого контакта: контакты и условия указаны."
    elif score >= 50:
        base = "Подходит для связи, часть условий стоит уточнить при звонке."
    else:
        base = "Информации мало — потребуется уточнить контакты и условия."
    extras = []
    if supplier.get("certificates"):
        extras.append("есть сертификаты/документы")
    if supplier.get("delivery"):
        extras.append("организована доставка")
    if supplier.get("min_order"):
        extras.append(f"минимальный заказ: {supplier['min_order']}")
    if extras:
        base += " Плюсы: " + ", ".join(extras) + "."
    return base


def heuristic_summary(supplier: dict) -> str:
    parts = [supplier.get("name", "")]
    if supplier.get("category"):
        parts.append(f"категория «{supplier['category']}»")
    if supplier.get("city"):
        parts.append(supplier["city"])
    head = ", ".join(p for p in parts if p)
    products = supplier.get("products") or ""
    short = products[:140] + ("…" if len(products) > 140 else "")
    return f"{head}. {short}".strip()


def _domain(url: str) -> str:
    if not url:
        return ""
    cleaned = re.sub(r"^https?://", "", url.lower())
    cleaned = re.sub(r"^www\.", "", cleaned)
    return cleaned.split("/")[0]


def find_duplicates(suppliers: list) -> dict:
    seen_domains = {}
    seen_names = {}
    result = {}
    for supplier in suppliers:
        sid = supplier["id"]
        domain = _domain(supplier.get("website"))
        name = re.sub(r"[«»\"().]", "", (supplier.get("name") or "").lower()).strip()
        if domain and domain in seen_domains:
            result[sid] = seen_domains[domain]
        elif name and name in seen_names:
            result[sid] = seen_names[name]
        else:
            if domain:
                seen_domains[domain] = sid
            if name:
                seen_names[name] = sid
    return result
