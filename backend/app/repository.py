import json
from typing import List, Optional

from . import database, data_loader, text_search
from .config import JSON_FIELDS

STEM_FIELDS = ("name", "products", "notes", "category", "city", "region")


class SupplierRepository:
    def __init__(self):
        self._enrichment = {}
        self._stems = {}
        self.reload()

    def reload(self, reseed: bool = False) -> None:
        database.ensure_ready()
        if reseed:
            database.reseed()
        self._enrichment = data_loader.load_enrichment()
        self._stems = {}
        for row in database.fetch_all():
            blob = " ".join(str(row.get(f) or "") for f in STEM_FIELDS)
            self._stems[row["id"]] = text_search.stems(blob)

    def _decorate(self, row: dict) -> dict:
        record = dict(row)
        for field in JSON_FIELDS:
            value = record.get(field)
            if isinstance(value, str):
                record[field] = json.loads(value)
            elif value is None:
                record[field] = []
        record["enrichment"] = self._enrichment.get(row["id"])
        record["_stems"] = self._stems.get(row["id"], set())
        return record

    def query(self, category: Optional[str] = None, location: Optional[str] = None) -> List[dict]:
        return [self._decorate(row) for row in database.fetch(category, location)]

    def all(self) -> List[dict]:
        return self.query()

    def get(self, supplier_id: str) -> Optional[dict]:
        for row in database.fetch_all():
            if row["id"] == supplier_id:
                return self._decorate(row)
        return None

    def get_many(self, ids: List[str]) -> List[dict]:
        index = {row["id"]: row for row in database.fetch_all()}
        return [self._decorate(index[i]) for i in ids if i in index]

    def categories(self) -> List[str]:
        return database.distinct("category")

    def cities(self) -> List[str]:
        return database.distinct("city")


repository = SupplierRepository()
