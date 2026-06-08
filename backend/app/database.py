import json
import sqlite3
from typing import List, Optional

from .config import DB_FILE, SUPPLIERS_FILE, SUPPLIER_FIELDS, JSON_FIELDS


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn


def _existing_columns(conn: sqlite3.Connection) -> list:
    rows = conn.execute("PRAGMA table_info(suppliers)").fetchall()
    return [row["name"] for row in rows]


def init_db(conn: sqlite3.Connection) -> None:
    current = _existing_columns(conn)
    if current and current != list(SUPPLIER_FIELDS):
        conn.execute("DROP TABLE IF EXISTS suppliers")
        conn.commit()
    columns = ", ".join(f"{field} TEXT" for field in SUPPLIER_FIELDS if field != "id")
    conn.execute(
        f"CREATE TABLE IF NOT EXISTS suppliers (id TEXT PRIMARY KEY, {columns})"
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_category ON suppliers(category)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_city ON suppliers(city)")
    conn.commit()


def _encode(field: str, value):
    if field in JSON_FIELDS and value is not None:
        return json.dumps(value, ensure_ascii=False)
    return value


def _count(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) AS n FROM suppliers").fetchone()["n"]


def _source_count() -> int:
    with open(SUPPLIERS_FILE, encoding="utf-8") as fh:
        return len(json.load(fh))


def seed(conn: sqlite3.Connection, force: bool = False) -> int:
    if force:
        conn.execute("DELETE FROM suppliers")
        conn.commit()
    elif _count(conn) == _source_count():
        return 0
    else:
        conn.execute("DELETE FROM suppliers")
        conn.commit()

    with open(SUPPLIERS_FILE, encoding="utf-8") as fh:
        items = json.load(fh)

    placeholders = ", ".join("?" for _ in SUPPLIER_FIELDS)
    columns = ", ".join(SUPPLIER_FIELDS)
    rows = [tuple(_encode(field, item.get(field)) for field in SUPPLIER_FIELDS) for item in items]
    conn.executemany(
        f"INSERT OR REPLACE INTO suppliers ({columns}) VALUES ({placeholders})", rows
    )
    conn.commit()
    return len(rows)


def ensure_ready() -> None:
    conn = connect()
    try:
        init_db(conn)
        seed(conn, force=True)
    finally:
        conn.close()


def reseed() -> int:
    conn = connect()
    try:
        init_db(conn)
        return seed(conn, force=True)
    finally:
        conn.close()


def _filtered(conn, category, location) -> List[dict]:
    query = "SELECT * FROM suppliers"
    clauses = []
    params: list = []
    if category:
        clauses.append("category = ?")
        params.append(category)
    if location:
        clauses.append("(city LIKE ? OR region LIKE ?)")
        like = f"%{location}%"
        params.extend([like, like])
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    return [dict(row) for row in conn.execute(query, params).fetchall()]


def fetch(category: Optional[str] = None, location: Optional[str] = None) -> List[dict]:
    conn = connect()
    try:
        return _filtered(conn, category, location)
    finally:
        conn.close()


def fetch_all() -> List[dict]:
    return fetch()


def distinct(column: str) -> List[str]:
    conn = connect()
    try:
        rows = conn.execute(
            f"SELECT DISTINCT {column} AS value FROM suppliers WHERE {column} IS NOT NULL ORDER BY value"
        ).fetchall()
        return [row["value"] for row in rows]
    finally:
        conn.close()
