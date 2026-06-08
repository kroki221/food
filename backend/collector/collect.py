import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import normalize
import sources as src

BASE_DIR = Path(__file__).resolve().parent.parent
SUPPLIERS_FILE = BASE_DIR / "data" / "suppliers.json"
STAGING_FILE = BASE_DIR / "data" / "staging.json"
SEEDS_DIR = Path(__file__).resolve().parent / "seeds"
CATALOGS_FILE = Path(__file__).resolve().parent / "catalogs.json"


def load_existing() -> list:
    if not SUPPLIERS_FILE.exists():
        return []
    return json.loads(SUPPLIERS_FILE.read_text(encoding="utf-8"))


def load_presets() -> list:
    if not CATALOGS_FILE.exists():
        return []
    return json.loads(CATALOGS_FILE.read_text(encoding="utf-8"))


def preset_to_source(entry: dict) -> src.CatalogSource:
    return src.CatalogSource(
        entry["list_url"], entry.get("link_pattern", ""), entry.get("category"),
        entry.get("pages", 1), entry.get("limit", 20),
    )


def build_sources(args) -> list:
    result = [src.StaticSource(path) for path in sorted(SEEDS_DIR.glob("*.json"))]
    result.extend(src.WebPageSource(url, args.category) for url in args.url)
    if args.catalog:
        result.append(
            src.CatalogSource(
                args.catalog, args.link_pattern, args.category, args.pages, args.limit
            )
        )
    presets = load_presets()
    for entry in presets:
        if args.all_presets and entry.get("enabled", True):
            result.append(preset_to_source(entry))
        elif entry["preset"] in args.preset:
            result.append(preset_to_source(entry))
    return result


def gather(sources) -> list:
    collected = []
    for source in sources:
        try:
            collected.extend(source.fetch())
        except Exception as error:
            print(f"Источник {source.name} пропущен: {error}")
    return collected


def main():
    parser = argparse.ArgumentParser(description="Автосбор поставщиков в стейджинг")
    parser.add_argument("--url", action="append", default=[])
    parser.add_argument("--catalog", default=None)
    parser.add_argument("--link-pattern", dest="link_pattern", default="")
    parser.add_argument("--pages", type=int, default=1)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--category", default=None)
    parser.add_argument("--preset", action="append", default=[])
    parser.add_argument("--all-presets", dest="all_presets", action="store_true")
    parser.add_argument("--commit", action="store_true")
    args = parser.parse_args()

    existing = load_existing()
    sources = build_sources(args)
    raw = gather(sources)
    fresh = normalize.dedup(raw, existing)

    STAGING_FILE.write_text(json.dumps(fresh, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Собрано кандидатов: {len(raw)} | новых после дедупа: {len(fresh)}")
    print(f"Стейджинг: {STAGING_FILE}")

    if args.commit and fresh:
        merged = existing + fresh
        SUPPLIERS_FILE.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Добавлено в базу: {len(fresh)} | всего: {len(merged)}")


if __name__ == "__main__":
    main()
