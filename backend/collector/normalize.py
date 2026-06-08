import re

FIELDS = ("id", "name", "category", "products", "city", "region", "website",
          "phone", "email", "address", "source", "min_order", "delivery",
          "certificates", "price", "notes")

TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "h", "ц": "c", "ч": "ch", "ш": "sh", "щ": "sch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}


def slugify(name: str) -> str:
    low = (name or "").lower()
    out = []
    for ch in low:
        if ch in TRANSLIT:
            out.append(TRANSLIT[ch])
        elif ch.isalnum():
            out.append(ch)
        elif ch in " -_":
            out.append("-")
    slug = re.sub(r"-+", "-", "".join(out)).strip("-")
    return slug[:40] or "supplier"


def domain(url: str) -> str:
    if not url:
        return ""
    cleaned = re.sub(r"^https?://", "", url.lower())
    cleaned = re.sub(r"^www\.", "", cleaned)
    return cleaned.split("/")[0]


def to_record(raw: dict) -> dict:
    record = {field: raw.get(field) for field in FIELDS}
    if not record.get("id"):
        record["id"] = slugify(record.get("name") or record.get("website") or "")
    return record


def dedup(candidates: list, existing: list) -> list:
    names = {(item.get("name") or "").lower().strip() for item in existing}
    domains = {domain(item.get("website")) for item in existing if item.get("website")}
    ids = {item.get("id") for item in existing}

    result = []
    for raw in candidates:
        record = to_record(raw)
        name = (record.get("name") or "").lower().strip()
        dom = domain(record.get("website"))
        if not name:
            continue
        if name in names or (dom and dom in domains) or record["id"] in ids:
            continue
        names.add(name)
        if dom:
            domains.add(dom)
        ids.add(record["id"])
        result.append(record)
    return result
