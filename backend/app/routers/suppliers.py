import io
from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from .. import services
from ..repository import repository
from ..schemas import Supplier, SupplierList, CompareRequest, Facets

router = APIRouter(prefix="/api", tags=["suppliers"])

XLSX_MEDIA = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
EXPORT_HEADERS = [
    "Название", "Категория", "Город", "Регион работы", "Телефон", "Email",
    "Сайт", "Адрес", "Мин. заказ", "Доставка", "Документы и сертификаты",
    "Цены", "Готовность", "Источник",
]
EXPORT_WIDTHS = [28, 22, 16, 26, 18, 24, 28, 30, 18, 24, 32, 42, 12, 32]


def _price_text(price_list) -> str:
    parts = []
    for p in price_list or []:
        unit = p.get("unit")
        value = p.get("price") or ""
        parts.append(p.get("item", "") + ": " + value + ((" " + unit) if unit else ""))
    return "; ".join(parts)


@router.get("/health")
def health():
    return {"status": "ok", "total": len(repository.all())}


@router.get("/facets", response_model=Facets)
def facets():
    return Facets(categories=repository.categories(), cities=repository.cities())


@router.get("/suppliers", response_model=SupplierList)
def list_suppliers(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    location: Optional[str] = Query(None),
    sort: str = Query("readiness"),
):
    candidates = repository.query(category, location)
    items = services.search(candidates, q, sort)
    return SupplierList(total=len(items), items=items)


@router.get("/suppliers/{supplier_id}", response_model=Supplier)
def get_supplier(supplier_id: str):
    item = repository.get(supplier_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Поставщик не найден")
    return item


@router.post("/compare", response_model=SupplierList)
def compare(payload: CompareRequest):
    items = repository.get_many(payload.ids)
    return SupplierList(total=len(items), items=items)


@router.get("/export.xlsx")
def export_xlsx(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    location: Optional[str] = Query(None),
    sort: str = Query("readiness"),
):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter

    candidates = repository.query(category, location)
    items = services.search(candidates, q, sort)

    wb = Workbook()
    ws = wb.active
    ws.title = "Поставщики"
    ws.append(EXPORT_HEADERS)
    for it in items:
        enr = it.get("enrichment") or {}
        ws.append([
            it.get("name"), it.get("category"), it.get("city"), it.get("region"),
            it.get("phone"), it.get("email"), it.get("website"), it.get("address"),
            it.get("min_order"), it.get("delivery"), it.get("certificates"),
            _price_text(it.get("price_list")), enr.get("readiness_score", 0), it.get("source"),
        ])

    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill("solid", fgColor="036048")
    for idx, width in enumerate(EXPORT_WIDTHS, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width
    for cell in ws[1]:
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="center")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type=XLSX_MEDIA,
        headers={"Content-Disposition": "attachment; filename=suppliers.xlsx"},
    )


@router.post("/reload")
def reload_data():
    repository.reload(reseed=True)
    return {"status": "ok", "total": len(repository.all())}
