"""
Store locator queries: search, distance, live stock and opening hours.

Everything here only reads. Stock comes straight from
inventory.quantity_available (a generated column, never written here).

Privacy: a shopper's coordinates (lat, lng) are used inside one SQL query to
work out distances and are then forgotten. They are never stored, logged or
sent anywhere else.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

# Stores whose code starts with this are fictitious development samples.
SAMPLE_PREFIX = "DEV-"
# 1 to this many units counts as "low stock" (same rule as the website).
LOW_STOCK = 3
EARTH_RADIUS_KM = 6371.0088
WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _india_timezone():
    """Asia/Kolkata, or a fixed UTC+05:30 where the zone database is missing
    (Windows without the tzdata package). India has no daylight saving, so
    the two always agree."""
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo("Asia/Kolkata")
    except Exception:  # noqa: BLE001 - ZoneInfoNotFoundError, or no zoneinfo at all
        return timezone(timedelta(hours=5, minutes=30), "IST")


INDIA = _india_timezone()


def stock_level(units: int | None) -> str | None:
    if units is None:
        return None
    if units <= 0:
        return "out"
    return "low" if units <= LOW_STOCK else "in"


def area_of(name: str) -> str | None:
    """"Dev Test Store - Sample Nagar" -> "Sample Nagar"."""
    return name.split(" - ", 1)[1].strip() if " - " in name else None


def open_now(hours: dict | None, now: datetime | None = None) -> bool | None:
    """True / False from the weekly hours, or None when they're unknown or unreadable."""
    if not isinstance(hours, dict):
        return None
    now = (now or datetime.now(INDIA)).astimezone(INDIA)
    today = hours.get(WEEKDAYS[now.weekday()])
    if not isinstance(today, list):
        return None
    clock = now.strftime("%H:%M")
    for span in today:
        if not (isinstance(span, list) and len(span) == 2 and all(isinstance(t, str) for t in span)):
            return None
        opens, closes = span
        if opens <= clock < closes:
            return True
    return False


_has_hours_column: bool | None = None


def _hours_column(db: Session) -> str:
    """opening_hours exists once migration 005 has run; before that, no hours."""
    global _has_hours_column
    if _has_hours_column is None:
        _has_hours_column = bool(
            db.execute(
                text(
                    "SELECT 1 FROM information_schema.columns "
                    "WHERE table_name = 'stores' AND column_name = 'opening_hours'"
                )
            ).first()
        )
    return "s.opening_hours" if _has_hours_column else "NULL::jsonb"


def variants_for(db: Session, sku: str | None, product_id: int | None) -> list[int] | None:
    """Active variant ids for a SKU (any letter case) or a product. [] when not found."""
    if sku:
        rows = db.execute(
            text(
                """
                SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id
                WHERE upper(v.sku) = upper(:sku) AND v.is_active AND p.is_active
                """
            ),
            {"sku": sku.strip()},
        ).scalars()
        return list(rows)
    if product_id:
        rows = db.execute(
            text(
                """
                SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id
                WHERE p.id = :pid AND v.is_active AND p.is_active
                """
            ),
            {"pid": product_id},
        ).scalars()
        return list(rows)
    return None


@dataclass
class Origin:
    """Where distances are measured from, for this request only."""

    lat: float
    lng: float


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def find_stores(
    db: Session,
    *,
    q: str | None = None,
    city: str | None = None,
    state: str | None = None,
    variant_ids: list[int] | None = None,
    in_stock_only: bool = False,
    origin: Origin | None = None,
    radius_km: float | None = None,
    sort: str | None = None,
    store_key: str | None = None,
) -> list[dict]:
    """Active stores matching the filters, each with distance and stock where asked."""
    params: dict = {}
    where = ["s.is_active"]
    if q and q.strip():
        params["q"] = f"%{_escape_like(q.strip().lower())}%"
        params["pin"] = f"{_escape_like(q.strip())}%"
        where.append(
            "(lower(s.name) LIKE :q OR lower(s.city) LIKE :q OR lower(s.state) LIKE :q"
            " OR lower(s.address_line1) LIKE :q OR lower(coalesce(s.address_line2, '')) LIKE :q"
            " OR s.postal_code LIKE :pin OR lower(s.store_code) LIKE :q)"
        )
    if city:
        params["city"] = city.strip().lower()
        where.append("lower(s.city) = :city")
    if state:
        params["state"] = state.strip().lower()
        where.append("lower(s.state) = :state")
    if store_key:
        if store_key.isdigit():
            params["sid"] = int(store_key)
            where.append("s.id = :sid")
        else:
            params["code"] = store_key.upper()
            where.append("s.store_code = :code")

    if origin:
        params["lat"], params["lng"] = origin.lat, origin.lng
        # Haversine via the spherical law of cosines. The acos() argument is
        # clamped to [-1, 1]: rounding can push it a hair past 1 when the
        # shopper stands exactly at a store, which would be a domain error.
        distance = (
            f"CASE WHEN s.latitude IS NULL THEN NULL ELSE {EARTH_RADIUS_KM} * acos(LEAST(1.0, GREATEST(-1.0,"
            " cos(radians(:lat)) * cos(radians(s.latitude::float8))"
            " * cos(radians(s.longitude::float8) - radians(:lng))"
            " + sin(radians(:lat)) * sin(radians(s.latitude::float8))))) END"
        )
    else:
        distance = "NULL::float8"

    if variant_ids is not None:
        params["vids"] = variant_ids or [0]
        stock_join = (
            "LEFT JOIN (SELECT store_id, sum(quantity_available)::int AS units FROM inventory"
            " WHERE variant_id = ANY(:vids) GROUP BY store_id) AS st ON st.store_id = s.id"
        )
        units = "coalesce(st.units, 0)"
    else:
        stock_join, units = "", "NULL::int"

    sql = f"""
        SELECT * FROM (
            SELECT s.id, s.store_code, s.name, s.address_line1, s.address_line2, s.city, s.state,
                   s.postal_code, s.phone, s.latitude::float8 AS latitude, s.longitude::float8 AS longitude,
                   {_hours_column(db)} AS opening_hours,
                   {distance} AS distance_km,
                   {units} AS units
            FROM stores s {stock_join}
            WHERE {' AND '.join(where)}
        ) AS found
        WHERE TRUE
    """
    if in_stock_only and variant_ids is not None:
        sql += " AND units > 0"
    if origin and radius_km is not None:
        params["radius"] = radius_km
        sql += " AND distance_km <= :radius"
    order = {
        "distance": "distance_km NULLS LAST, name",
        "stock": "units DESC NULLS LAST, distance_km NULLS LAST, name",
        "name": "name",
    }.get(sort or "", "id")
    sql += f" ORDER BY {order}, id"

    rows = db.execute(text(sql), params).mappings().all()
    return [_store_out(row) for row in rows]


def _store_out(row) -> dict:
    sample = row["store_code"].startswith(SAMPLE_PREFIX)
    hours = row["opening_hours"]
    units = row["units"]
    return {
        "id": row["id"],
        "store_code": row["store_code"],
        "name": row["name"],
        "area": area_of(row["name"]),
        "address_line1": row["address_line1"],
        "address_line2": row["address_line2"],
        "city": row["city"],
        "state": row["state"],
        "postal_code": row["postal_code"],
        "phone": row["phone"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "distance_km": round(row["distance_km"], 1) if row["distance_km"] is not None else None,
        "stock": None if units is None else {"units": units, "level": stock_level(units)},
        "hours": hours,
        "open_now": open_now(hours),
        "is_sample": sample,
        "hours_are_sample": sample and hours is not None,
    }


def stock_summary(db: Session, store_id: int) -> list[dict]:
    """Every phone this store holds, with each option's live units (read-only)."""
    rows = db.execute(
        text(
            """
            SELECT p.id AS product_id, p.slug, p.brand, p.name,
                   v.sku, v.color_name, v.color_hex, v.storage_gb, v.price::float8 AS price,
                   i.quantity_available AS units
            FROM inventory i
            JOIN product_variants v ON v.id = i.variant_id AND v.is_active
            JOIN products p ON p.id = v.product_id AND p.is_active
            WHERE i.store_id = :sid
            ORDER BY p.brand, p.name, v.storage_gb NULLS FIRST, v.color_name
            """
        ),
        {"sid": store_id},
    ).mappings()
    products: dict[int, dict] = {}
    for row in rows:
        product = products.setdefault(
            row["product_id"],
            {"slug": row["slug"], "brand": row["brand"], "name": row["name"], "units": 0, "variants": []},
        )
        product["units"] += max(0, row["units"])
        product["variants"].append(
            {
                "sku": row["sku"],
                "color_name": row["color_name"],
                "color_hex": row["color_hex"],
                "storage_gb": row["storage_gb"],
                "price": row["price"],
                "units": row["units"],
                "level": stock_level(row["units"]),
            }
        )
    out = list(products.values())
    for product in out:
        product["level"] = stock_level(product["units"])
    return out
