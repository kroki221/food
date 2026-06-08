from typing import List, Optional

from . import text_search


def _readiness(item: dict) -> int:
    enrichment = item.get("enrichment") or {}
    return enrichment.get("readiness_score", 0)


def search(
    items: List[dict],
    query: Optional[str] = None,
    sort: str = "readiness",
) -> List[dict]:
    result = items

    if query:
        result = [i for i in result if text_search.matches(query, i.get("_stems", set()))]

    if sort == "readiness":
        result = sorted(result, key=_readiness, reverse=True)
    elif sort == "name":
        result = sorted(result, key=lambda i: (i.get("name") or "").lower())

    return result
