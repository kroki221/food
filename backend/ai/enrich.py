import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import scoring

BASE_DIR = Path(__file__).resolve().parent.parent
SUPPLIERS_FILE = BASE_DIR / "data" / "suppliers.json"
ENRICHMENT_FILE = BASE_DIR / "data" / "enrichment.json"
DEFAULT_TTL_DAYS = 7
LLM_MODEL = "claude-haiku-4-5-20251001"


def load_suppliers():
    with open(SUPPLIERS_FILE, encoding="utf-8") as fh:
        return json.load(fh)


def cache_is_fresh(ttl_days: int) -> bool:
    if not ENRICHMENT_FILE.exists():
        return False
    age_seconds = time.time() - ENRICHMENT_FILE.stat().st_mtime
    return age_seconds < ttl_days * 86400


def llm_summaries(suppliers):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return None
    try:
        import anthropic
    except ImportError:
        return None

    client = anthropic.Anthropic(api_key=key)
    payload = [
        {
            "id": s["id"],
            "name": s.get("name"),
            "category": s.get("category"),
            "products": s.get("products"),
            "region": s.get("region"),
            "delivery": s.get("delivery"),
            "certificates": s.get("certificates"),
            "min_order": s.get("min_order"),
        }
        for s in suppliers
    ]
    prompt = (
        "Ты помогаешь байеру выбирать поставщиков продуктов питания. "
        "Для каждого поставщика из JSON напиши краткое резюме (1-2 предложения) "
        "на русском, объясняющее, кому он подойдёт. "
        "Верни строго JSON-массив объектов {id, summary} без пояснений.\n\n"
        + json.dumps(payload, ensure_ascii=False)
    )
    try:
        response = client.messages.create(
            model=LLM_MODEL,
            max_tokens=2000,
            messages=[{"role": "user", "content": prompt}],
        )
        text = response.content[0].text.strip()
        start = text.find("[")
        end = text.rfind("]")
        parsed = json.loads(text[start : end + 1])
        return {item["id"]: item["summary"] for item in parsed}
    except Exception:
        return None


def llm_prices(suppliers):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return {}
    try:
        import anthropic
    except ImportError:
        return {}

    candidates = [
        s for s in suppliers
        if not s.get("price") and (s.get("products") or s.get("notes") or s.get("min_order"))
    ]
    if not candidates:
        return {}

    client = anthropic.Anthropic(api_key=key)
    payload = [
        {
            "id": s["id"],
            "text": " ".join(filter(None, [s.get("products"), s.get("min_order"), s.get("notes")])),
        }
        for s in candidates
    ]
    prompt = (
        "Из текста о поставщиках извлеки упоминания цен. "
        "Для каждого верни короткую строку цены (например «от 65 руб/кг») или null, если цены нет. "
        "Не придумывай числа. Верни строго JSON-массив {id, price}.\n\n"
        + json.dumps(payload, ensure_ascii=False)
    )
    try:
        response = client.messages.create(
            model=LLM_MODEL,
            max_tokens=1500,
            messages=[{"role": "user", "content": prompt}],
        )
        text = response.content[0].text.strip()
        parsed = json.loads(text[text.find("["): text.rfind("]") + 1])
        return {item["id"]: item["price"] for item in parsed if item.get("price")}
    except Exception:
        return {}


def build_enrichment(suppliers, summaries, price_hints):
    now = datetime.now(timezone.utc).isoformat()
    method = "llm+heuristic" if summaries else "heuristic"
    duplicates = scoring.find_duplicates(suppliers)
    result = {}
    for supplier in suppliers:
        score = scoring.readiness_score(supplier)
        summary = None
        if summaries:
            summary = summaries.get(supplier["id"])
        if not summary:
            summary = scoring.heuristic_summary(supplier)
        price_hint = price_hints.get(supplier["id"]) or scoring.extract_price(supplier)
        result[supplier["id"]] = {
            "summary": summary,
            "completeness": scoring.completeness(supplier),
            "readiness_score": score,
            "recommendation": scoring.recommendation(supplier, score),
            "readiness_breakdown": scoring.readiness_breakdown(supplier),
            "tags": scoring.tags(supplier),
            "price_hint": price_hint,
            "duplicate_of": duplicates.get(supplier["id"]),
            "generated_at": now,
            "method": method,
        }
    return result


def normalize_categories(suppliers):
    changed = 0
    for supplier in suppliers:
        canonical = scoring.normalize_category(supplier.get("category"))
        if canonical and canonical != supplier.get("category"):
            supplier["category"] = canonical
            changed += 1
    return changed


def main():
    parser = argparse.ArgumentParser(description="Батч-обогащение поставщиков")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--ttl", type=int, default=DEFAULT_TTL_DAYS)
    args = parser.parse_args()

    if not args.force and cache_is_fresh(args.ttl):
        print(f"Кэш {ENRICHMENT_FILE.name} актуален, пропускаю. Запусти с --force для пересчёта.")
        return

    suppliers = load_suppliers()
    normalize_categories(suppliers)
    summaries = llm_summaries(suppliers)
    price_hints = llm_prices(suppliers)
    enrichment = build_enrichment(suppliers, summaries, price_hints)

    with open(ENRICHMENT_FILE, "w", encoding="utf-8") as fh:
        json.dump(enrichment, fh, ensure_ascii=False, indent=2)

    mode = "LLM + эвристика" if summaries else "эвристика (без LLM)"
    dupes = sum(1 for v in enrichment.values() if v["duplicate_of"])
    prices = sum(1 for v in enrichment.values() if v["price_hint"])
    print(f"Обогащено поставщиков: {len(enrichment)} | режим: {mode}")
    print(f"Найдено цен: {prices} | помечено дубликатов: {dupes}")
    print(f"Результат: {ENRICHMENT_FILE}")


if __name__ == "__main__":
    main()
