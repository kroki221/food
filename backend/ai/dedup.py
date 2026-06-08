import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import scoring

BASE_DIR = Path(__file__).resolve().parent.parent
SUPPLIERS_FILE = BASE_DIR / "data" / "suppliers.json"

MERGE_FIELDS = ("products", "city", "region", "website", "phone", "email",
                "address", "source", "min_order", "delivery", "certificates", "price")


def merge_into(primary: dict, duplicate: dict) -> int:
    filled = 0
    for field in MERGE_FIELDS:
        if not primary.get(field) and duplicate.get(field):
            primary[field] = duplicate[field]
            filled += 1
    note = duplicate.get("notes")
    if note and note not in (primary.get("notes") or ""):
        primary["notes"] = " ".join(filter(None, [primary.get("notes"), note]))
    return filled


def deduplicate(suppliers: list):
    by_id = {s["id"]: s for s in suppliers}
    pairs = scoring.find_duplicates(suppliers)
    removed = []
    filled = 0
    for dup_id, primary_id in pairs.items():
        primary = by_id.get(primary_id)
        duplicate = by_id.get(dup_id)
        if primary and duplicate:
            filled += merge_into(primary, duplicate)
            removed.append(dup_id)
    kept = [s for s in suppliers if s["id"] not in removed]
    return kept, removed, filled


def main():
    parser = argparse.ArgumentParser(description="Слияние дубликатов поставщиков")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    suppliers = json.loads(SUPPLIERS_FILE.read_text(encoding="utf-8"))
    kept, removed, filled = deduplicate(suppliers)

    if not removed:
        print("Дубликаты не найдены.")
        return

    print(f"Найдено дубликатов: {len(removed)} | перенесено полей: {filled}")
    for rid in removed:
        print(f"  слит и удалён: {rid}")

    if args.apply:
        SUPPLIERS_FILE.write_text(json.dumps(kept, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Применено. Осталось поставщиков: {len(kept)}")
    else:
        print("Это предпросмотр. Запусти с --apply, чтобы записать изменения.")


if __name__ == "__main__":
    main()
