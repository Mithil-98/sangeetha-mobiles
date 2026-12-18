"""
Store locator tests. Expected answers are read from the database (stores,
coordinates, stock), never typed in here, and every test runs in a
rolled-back transaction (see conftest.py).

Run from the backend folder:  python -m pytest
"""

import math
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException, Response
from sqlalchemy import text

from app import store_locator
from app.routers.catalogue import get_store, list_stores

PINK_SKU = "DEV-IP16-128-PNK"


def stores(db, **params):
    args = dict(
        q=None, city=None, state=None, sku=None, product_id=None, in_stock_only=False,
        lat=None, lng=None, radius_km=None, sort=None,
    )
    args.update(params)
    return list_stores(db=db, response=Response(), **args)


def detail(db, key, **params):
    args = dict(sku=None, product_id=None, lat=None, lng=None)
    args.update(params)
    return get_store(db=db, response=Response(), store=key, **args)


def active_rows(db):
    return db.execute(
        text(
            "SELECT id, store_code, name, city, state, postal_code, latitude::float8 AS lat,"
            " longitude::float8 AS lng FROM stores WHERE is_active ORDER BY id"
        )
    ).mappings().all()


def units_by_store(db, sku):
    rows = db.execute(
        text(
            """
            SELECT i.store_id, sum(i.quantity_available)::int FROM inventory i
            JOIN product_variants v ON v.id = i.variant_id WHERE upper(v.sku) = upper(:sku)
            GROUP BY i.store_id
            """
        ),
        {"sku": sku},
    ).all()
    return dict(rows)


def haversine(lat1, lng1, lat2, lng2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat, dlng = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlng / 2) ** 2
    return 2 * store_locator.EARTH_RADIUS_KM * math.asin(math.sqrt(a))


@pytest.fixture
def rows(db):
    found = active_rows(db)
    if not found:
        pytest.skip("No active stores in this database")
    return found


@pytest.fixture
def located(rows):
    with_coords = [row for row in rows if row["lat"] is not None]
    if len(with_coords) < 2:
        pytest.skip("Needs the dev sample coordinates (database/dev/005_dev_store_locator_samples.sql)")
    return with_coords


# ---------------------------------------------------------------------------
# Listing and search
# ---------------------------------------------------------------------------


def test_lists_every_active_store_in_store_order(db, rows):
    """No parameters: the same list as before the locator, in store order."""
    assert [store["id"] for store in stores(db)] == [row["id"] for row in rows]


def test_every_dev_store_is_labelled_sample(db, rows):
    for store in stores(db):
        assert store["is_sample"] == store["store_code"].startswith("DEV-")
        if store["hours"] is None:
            assert store["open_now"] is None, "never 'open now' without hours"


@pytest.mark.parametrize("field", ["city", "postal_code", "name"])
def test_search_by_city_pin_and_name(db, rows, field):
    row = rows[0]
    typed = {"city": row["city"][:4], "postal_code": row["postal_code"][:4], "name": row["name"].split()[-1]}[field]
    found = [store["id"] for store in stores(db, q=typed)]
    assert row["id"] in found
    expected = [
        r["id"] for r in rows
        if typed.lower() in r["city"].lower() or r["postal_code"].startswith(typed)
        or typed.lower() in r["name"].lower() or typed.lower() in r["state"].lower()
        or typed.lower() in r["store_code"].lower()
    ]
    assert set(found) >= set(expected)


def test_city_filter_ignores_case(db, rows):
    city = rows[0]["city"]
    upper = [store["id"] for store in stores(db, city=city.upper())]
    assert upper == [row["id"] for row in rows if row["city"].lower() == city.lower()]


def test_search_wildcards_are_literal(db, rows):
    assert stores(db, q="%") == []
    assert stores(db, q="_") == []


# ---------------------------------------------------------------------------
# Distance
# ---------------------------------------------------------------------------


def test_distance_order_matches_haversine(db, located):
    here = located[0]
    found = stores(db, lat=here["lat"], lng=here["lng"], sort="distance")
    with_distance = [store for store in found if store["distance_km"] is not None]
    assert with_distance[0]["id"] == here["id"]
    assert with_distance[0]["distance_km"] == 0.0, "same point: 0 km, no acos() domain error"
    distances = [store["distance_km"] for store in with_distance]
    assert distances == sorted(distances)
    for store in with_distance:
        row = next(r for r in located if r["id"] == store["id"])
        assert store["distance_km"] == pytest.approx(haversine(here["lat"], here["lng"], row["lat"], row["lng"]), abs=0.2)


def test_radius_filter(db, located):
    here = located[0]
    far = max(haversine(here["lat"], here["lng"], r["lat"], r["lng"]) for r in located)
    radius = far / 2 if far > 1 else 1
    found = stores(db, lat=here["lat"], lng=here["lng"], radius_km=radius)
    expected = {r["id"] for r in located if haversine(here["lat"], here["lng"], r["lat"], r["lng"]) <= radius}
    assert {store["id"] for store in found} == expected


def test_distance_needs_both_coordinates(db, rows):
    with pytest.raises(HTTPException) as error:
        stores(db, lat=17.0)
    assert error.value.status_code == 422
    with pytest.raises(HTTPException):
        stores(db, radius_km=10)


def test_coordinate_bounds_in_route_signature():
    """FastAPI refuses impossible coordinates (422) before any query runs."""
    import inspect

    params = inspect.signature(list_stores).parameters
    lat_meta = params["lat"].annotation.__metadata__[0]
    lng_meta = params["lng"].annotation.__metadata__[0]
    lat_rules = {type(m).__name__: m for m in lat_meta.metadata}
    lng_rules = {type(m).__name__: m for m in lng_meta.metadata}
    assert lat_rules["Ge"].ge == -90 and lat_rules["Le"].le == 90
    assert lng_rules["Ge"].ge == -180 and lng_rules["Le"].le == 180


# ---------------------------------------------------------------------------
# Live stock
# ---------------------------------------------------------------------------


def test_sku_stock_matches_inventory(db, rows):
    expected = units_by_store(db, PINK_SKU)
    if not expected:
        pytest.skip(f"{PINK_SKU} is not in this database")
    for store in stores(db, sku=PINK_SKU.lower()):
        units = expected.get(store["id"], 0)
        assert store["stock"]["units"] == units
        assert store["stock"]["level"] == ("out" if units <= 0 else "low" if units <= 3 else "in")


def test_in_stock_only_and_stock_sort(db, rows):
    expected = units_by_store(db, PINK_SKU)
    if not expected:
        pytest.skip(f"{PINK_SKU} is not in this database")
    in_stock = stores(db, sku=PINK_SKU, in_stock_only=True)
    assert {store["id"] for store in in_stock} == {sid for sid, units in expected.items() if units > 0}
    by_stock = [store["stock"]["units"] for store in stores(db, sku=PINK_SKU, sort="stock")]
    assert by_stock == sorted(by_stock, reverse=True)


def test_pink_sku_out_of_stock_is_honest(db, rows):
    """Whatever the database holds, the list tells the truth: when every
    store is at 0, every store says "out" and in_stock_only finds none."""
    expected = units_by_store(db, PINK_SKU)
    if not expected:
        pytest.skip(f"{PINK_SKU} is not in this database")
    everywhere = stores(db, sku=PINK_SKU)
    in_stock = stores(db, sku=PINK_SKU, in_stock_only=True)
    if sum(max(0, units) for units in expected.values()) == 0:
        assert everywhere and all(store["stock"] == {"units": 0, "level": "out"} for store in everywhere)
        assert in_stock == []
    else:
        assert in_stock and all(store["stock"]["units"] > 0 for store in in_stock)


def test_sold_out_everywhere_skus(db, rows):
    """Any SKU with no stock anywhere (found in the data, not assumed) shows as out everywhere."""
    sold_out = db.execute(
        text(
            """
            SELECT v.sku FROM product_variants v JOIN inventory i ON i.variant_id = v.id
            WHERE v.is_active GROUP BY v.sku HAVING sum(i.quantity_available) <= 0 LIMIT 3
            """
        )
    ).scalars().all()
    if not sold_out:
        pytest.skip("No SKU is sold out everywhere right now")
    for sku in sold_out:
        assert all(store["stock"]["level"] == "out" for store in stores(db, sku=sku))
        assert stores(db, sku=sku, in_stock_only=True) == []


def test_in_stock_only_needs_a_product(db, rows):
    with pytest.raises(HTTPException) as error:
        stores(db, in_stock_only=True)
    assert error.value.status_code == 422


def test_unknown_sku_is_404(db, rows):
    with pytest.raises(HTTPException) as error:
        stores(db, sku="DEV-NOPE-000")
    assert error.value.status_code == 404


# ---------------------------------------------------------------------------
# Store detail
# ---------------------------------------------------------------------------


def test_detail_by_id_and_code(db, rows):
    row = rows[0]
    by_id = detail(db, str(row["id"]))
    by_code = detail(db, row["store_code"].lower())
    assert by_id["id"] == by_code["id"] == row["id"]
    total = db.execute(
        text(
            """
            SELECT coalesce(sum(greatest(i.quantity_available, 0)), 0) FROM inventory i
            JOIN product_variants v ON v.id = i.variant_id AND v.is_active
            JOIN products p ON p.id = v.product_id AND p.is_active
            WHERE i.store_id = :sid
            """
        ),
        {"sid": row["id"]},
    ).scalar_one()
    assert sum(product["units"] for product in by_id["products"]) == total
    assert "created_at" not in by_id and "is_active" not in by_id


def test_unknown_store_is_404(db, rows):
    missing = max(row["id"] for row in rows) + 1000
    for key in (str(missing), "DEV-NOWHERE-999"):
        with pytest.raises(HTTPException) as error:
            detail(db, key)
        assert error.value.status_code == 404


# ---------------------------------------------------------------------------
# Opening hours
# ---------------------------------------------------------------------------


def test_open_now_rules():
    hours = {day: [["10:00", "21:00"]] for day in store_locator.WEEKDAYS}
    ist = timezone(timedelta(hours=5, minutes=30))
    monday = datetime(2026, 12, 14, tzinfo=ist)
    assert store_locator.open_now(hours, monday.replace(hour=12)) is True
    assert store_locator.open_now(hours, monday.replace(hour=9, minute=59)) is False
    assert store_locator.open_now(hours, monday.replace(hour=21)) is False
    assert store_locator.open_now({**hours, "mon": []}, monday.replace(hour=12)) is False
    assert store_locator.open_now(None) is None
    assert store_locator.open_now({"mon": "nonsense"}, monday) is None
    # 04:00 UTC is 09:30 in India: closed
    assert store_locator.open_now(hours, datetime(2026, 12, 14, 4, 0, tzinfo=timezone.utc)) is False


def test_india_time_falls_back_to_fixed_offset(monkeypatch):
    """Windows without tzdata: a fixed UTC+05:30 gives the same answers."""
    import builtins

    real_import = builtins.__import__

    def no_zoneinfo(name, *args, **kwargs):
        if name == "zoneinfo":
            raise ImportError("no zoneinfo")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", no_zoneinfo)
    zone = store_locator._india_timezone()
    assert zone.utcoffset(datetime(2026, 6, 1)) == timedelta(hours=5, minutes=30)


# --- PIN codes with no branch: the nearest stores, never "0 stores" -------------------


def test_pin_with_no_branch_falls_back_to_nearest(db, located):
    from app.pin_lookup import resolve_pin

    pin = "502319"
    assert all(row["postal_code"] != pin for row in located)
    place = resolve_pin(pin)
    found = stores(db, q=pin)
    assert found, "a valid PIN with no branch must still list stores"
    assert all(store["pin_fallback"] == {"pin": pin, "region": place.region, "precision": "district"} for store in found)
    expected = sorted(located, key=lambda row: haversine(place.lat, place.lng, row["lat"], row["lng"]))
    assert [store["id"] for store in found] == [row["id"] for row in expected][: len(found)]
    distances = [store["distance_km"] for store in found]
    assert distances == sorted(distances)


def test_pin_fallback_keeps_the_stock_filter(db, rows):
    found = stores(db, q="502319", sku=PINK_SKU, in_stock_only=True)
    assert all(store["stock"]["units"] > 0 for store in found)


def test_exact_pin_match_has_no_fallback(db, rows):
    pin = rows[0]["postal_code"]
    found = stores(db, q=pin)
    assert found and all(store.get("pin_fallback") is None for store in found)


def test_text_and_invalid_pins_do_not_fall_back(db, rows):
    assert stores(db, q="no such store zzz") == []
    assert stores(db, q="902319") == []  # Army Postal Service: no fixed place
