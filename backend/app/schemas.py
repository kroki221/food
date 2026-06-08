from typing import Optional, List
from pydantic import BaseModel


class Enrichment(BaseModel):
    summary: Optional[str] = None
    completeness: int = 0
    readiness_score: int = 0
    recommendation: Optional[str] = None
    readiness_breakdown: List[dict] = []
    tags: List[str] = []
    price_hint: Optional[str] = None
    duplicate_of: Optional[str] = None
    generated_at: Optional[str] = None
    method: Optional[str] = None


class PriceItem(BaseModel):
    item: str
    price: Optional[str] = None
    unit: Optional[str] = None


class Supplier(BaseModel):
    id: str
    name: str
    category: str
    products: Optional[str] = None
    city: Optional[str] = None
    region: Optional[str] = None
    website: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    source: Optional[str] = None
    min_order: Optional[str] = None
    delivery: Optional[str] = None
    certificates: Optional[str] = None
    price: Optional[str] = None
    price_list: List[PriceItem] = []
    notes: Optional[str] = None
    enrichment: Optional[Enrichment] = None


class SupplierList(BaseModel):
    total: int
    items: List[Supplier]


class CompareRequest(BaseModel):
    ids: List[str]


class Facets(BaseModel):
    categories: List[str]
    cities: List[str]
