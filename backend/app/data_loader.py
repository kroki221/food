import json
from typing import Dict

from .config import ENRICHMENT_FILE


def load_enrichment() -> Dict[str, dict]:
    if not ENRICHMENT_FILE.exists():
        return {}
    with open(ENRICHMENT_FILE, encoding="utf-8") as fh:
        return json.load(fh)
