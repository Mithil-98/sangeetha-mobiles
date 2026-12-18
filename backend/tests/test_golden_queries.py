"""
Golden queries: searches whose results must stay right as search changes.

Expected answers come from the database itself (prices, colours, stock),
never from numbers typed into this file, so the tests stay true for any
copy of the fictitious development data.

Run from the backend folder:  python -m pytest
"""

import math
from dataclasses import dataclass

import pytest
from fastapi import HTTPException, Response
from sqlalchemy import text

from app import search_sql
from app.routers.search import search_insights, search_results, search_suggestions

PINK_SKU = "DEV-IP16-128-PNK"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Row:
    product_id: int
    slug: str
    brand: str
    name: str
    sku: str
    colour: str | None
    storage_gb: int | None
    price: float
    mrp: float
    stock: int


def catalogue_rows(db) -> list[Row]:
    """
    Every active variant of an active PHONE, with its stock across active
    stores. Accessories are left out on purpose: a search with no product
    name in it ("phones under 80000", "cheapest samsung") means phones.
    """
    rows = db.execute(
        text(
            """
            SELECT p.id, p.slug, p.brand, p.name, v.sku, lower(v.color_name), v.storage_gb,
                   v.price::float, v.mrp::float,
                   COALESCE((
                       SELECT sum(i.quantity_available)
                       FROM inventory i JOIN stores s ON s.id = i.store_id AND s.is_active
                       WHERE i.variant_id = v.id
                   ), 0)::int
            FROM product_variants v
            JOIN products p ON p.id = v.product_id AND p.is_active
            JOIN categories c ON c.id = p.category_id AND c.slug = 'smartphones'
            WHERE v.is_active
            ORDER BY p.id, v.id
            """
        )
    ).all()
    return [Row(*row) for row in rows]


def search(db, q: str = "", **params):
    args = dict(
        mode="smart", brand=None, storage=None, colour=None, price=None, stock=None,
        store=None, xray=False, log=False, source="results_page",
    )
    args.update(params)
    return search_results(db=db, q=q, **args)


def suggest(db, q: str):
    return search_suggestions(db=db, response=Response(), q=q)


def names(result) -> list[str]:
    return [product.name for product in result.products]


def slugs(result) -> list[str]:
    return [product.slug for product in result.products]


def products_where(rows: list[Row], test) -> set[str]:
    return {row.slug for row in rows if test(row)}


@pytest.fixture
def rows(db) -> list[Row]:
    found = catalogue_rows(db)
    if not found:
        pytest.skip("The development catalogue is empty")
    return found


@pytest.fixture
def pink(rows) -> Row:
    for row in rows:
        if row.sku == PINK_SKU:
            return row
    pytest.skip(f"{PINK_SKU} is not in this database")


# ---------------------------------------------------------------------------
# Exact SKU
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("typed", [PINK_SKU, PINK_SKU.lower(), f"  {PINK_SKU}  "])
def test_exact_sku_is_first(db, pink, typed):
    result = search(db, typed)
    assert result.products, "an exact SKU must always find its phone"
    assert result.products[0].slug == pink.slug
    assert result.match_info[pink.slug].matched_sku == PINK_SKU


def test_exact_sku_shows_real_stock(db, pink):
    """The stock shown for the SKU is the database's own number, in stock or not."""
    result = search(db, PINK_SKU)
    variant = next(v for v in result.products[0].variants if v.sku == PINK_SKU)
    assert variant.available == pink.stock
    assert (len(variant.in_stock_at) > 0) == (pink.stock > 0)


def test_sku_in_suggestions(db, pink):
    """A typed or scanned SKU suggests that phone, with that option's real stock."""
    result = suggest(db, PINK_SKU.lower())
    assert [p.slug for p in result.products] == [pink.slug]
    assert bool(result.products[0].store_cities) == (pink.stock > 0)


def test_other_skus_find_their_phone(db, rows):
    seen: set[int] = set()
    for row in rows:
        if row.product_id in seen:
            continue
        seen.add(row.product_id)
        result = search(db, row.sku)
        assert result.products[0].slug == row.slug, row.sku
        if len(seen) == 4:
            break


# ---------------------------------------------------------------------------
# Typos, Hinglish, abbreviations and spoken numbers
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("typed", "brand"),
    [("samsng", "Samsung"), ("galxy", "Samsung"), ("oneplsu", "OnePlus"), ("iphnoe", "Apple")],
)
def test_typos_are_corrected(db, rows, typed, brand):
    if not any(row.brand == brand for row in rows):
        pytest.skip(f"No {brand} phones in this database")
    result = search(db, typed)
    assert result.corrected_query
    assert result.products
    assert {p.brand for p in result.products} == {brand}


def test_typo_with_model_number(db, rows):
    result = search(db, "iphnoe 16")
    assert result.corrected_query and result.corrected_query.lower() == "iphone 16"
    assert result.products[0].name.lower().startswith("iphone 16")
    assert all("16" in name for name in names(result))


def test_unknown_model_number_finds_nothing(db, rows):
    """A model that isn't in the catalogue is not padded with look-alikes."""
    if any("18" in row.name for row in rows):
        pytest.skip("This database has a model 18")
    result = search(db, "iphone 18")
    assert result.products == []


def test_hinglish_cheapest_samsung(db, rows):
    result = search(db, "sasta samsung")
    assert result.normalized_query == "cheapest samsung"
    assert {p.brand for p in result.products} == {"Samsung"}
    lowest = [min(v.price for v in p.variants) for p in result.products]
    assert lowest == sorted(lowest)


def test_hinglish_budget(db, rows):
    result = search(db, "50 hazaar ke andar samsung chahiye")
    assert "under 50 thousand" in (result.normalized_query or "")
    expected = products_where(rows, lambda r: r.brand == "Samsung" and r.price <= 50000)
    assert set(slugs(result)) == expected
    if not expected:
        cheapest = min(r.price for r in rows if r.brand == "Samsung")
        raise_budget = next(r for r in result.relaxations if r.kind == "raise_budget")
        assert raise_budget.raise_to == cheapest


@pytest.mark.parametrize(
    ("typed", "normalized", "first"),
    [
        ("ip 17 pm", "iphone 17 pro max", "iPhone 17 Pro Max"),
        ("s25 u", "s25 ultra", "Galaxy S25 Ultra"),
        ("ip16 pro", "iphone 16 pro", "iPhone 16 Pro"),
    ],
)
def test_abbreviations(db, rows, typed, normalized, first):
    if first not in {row.name for row in rows}:
        pytest.skip(f"{first} is not in this database")
    result = search(db, typed)
    assert result.normalized_query == normalized
    assert result.products[0].name == first


def test_spoken_storage(db, rows):
    result = search(db, "eye phone two fifty six")
    assert result.normalized_query == "iphone 256 gb"
    assert "256 GB" in [item.label for item in result.understood]
    expected = products_where(rows, lambda r: r.brand == "Apple" and r.storage_gb == 256)
    assert set(slugs(result)) == expected


# ---------------------------------------------------------------------------
# Price caps and colours
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(("typed", "cap"), [("phones under 80000", 80000), ("iphone under 1 lakh", 100000)])
def test_price_caps(db, rows, typed, cap):
    result = search(db, typed)
    brand_ok = (lambda r: r.brand == "Apple") if "iphone" in typed else (lambda r: True)
    assert set(slugs(result)) == products_where(rows, lambda r: brand_ok(r) and r.price <= cap)
    for product in result.products:
        assert min(v.price for v in product.variants) <= cap


def test_colour_casing_is_ignored(db, rows):
    variants = [search(db, typed) for typed in ("pink iphone", "Pink iPhone", "PINK IPHONE")]
    assert slugs(variants[0]) == slugs(variants[1]) == slugs(variants[2])
    assert set(slugs(variants[0])) == products_where(rows, lambda r: r.brand == "Apple" and r.colour == "pink")


def test_colour_filter_casing(db, rows):
    lower = search(db, "iphone", colour="pink")
    upper = search(db, "iphone", colour="Pink")
    expected = len(products_where(rows, lambda r: r.brand == "Apple" and r.colour == "pink"))
    assert lower.filtered_count == upper.filtered_count == expected


def test_colour_facets_are_deduplicated(db, rows):
    result = search(db, "phones")
    assert len(result.facets.colours) == len({r.colour for r in rows if r.colour})
    values = [option.value for option in result.facets.colours]
    assert len(values) == len(set(values))
    assert all(value == value.lower() for value in values)


def test_facets_count_against_other_filters(db, rows):
    """A facet's counts ignore its own filter but respect every other one."""
    result = search(db, "iphone", colour="pink", storage="256")
    apple = [r for r in rows if r.brand == "Apple"]
    pink_count = next(o.count for o in result.facets.colours if o.value == "pink")
    assert pink_count == len(products_where(apple, lambda r: r.colour == "pink" and r.storage_gb == 256))
    storage_256 = next(o.count for o in result.facets.storage if o.value == "256")
    assert storage_256 == len(products_where(apple, lambda r: r.colour == "pink" and r.storage_gb == 256))
    in_stock = len(products_where(apple, lambda r: r.colour == "pink" and r.storage_gb == 256 and r.stock > 0))
    assert result.facets.in_stock.count == in_stock


# ---------------------------------------------------------------------------
# Zero results and the constraint breaker
# ---------------------------------------------------------------------------


def test_zero_result_breaker_counts(db, rows):
    if products_where(rows, lambda r: r.brand == "Samsung" and r.colour == "pink"):
        pytest.skip("This database has a pink Samsung")
    result = search(db, "samsung in pink")
    assert result.products == []
    by_dimension = {r.dimension: r for r in result.relaxations if r.kind == "drop"}
    assert by_dimension["colour"].count == len(products_where(rows, lambda r: r.brand == "Samsung"))
    assert by_dimension["brand"].count == len(products_where(rows, lambda r: r.colour == "pink"))


def test_breaker_smallest_budget_raise(db, rows):
    result = search(db, "pink phone under 30000")
    pinks = [r for r in rows if r.colour == "pink"]
    if any(r.price <= 30000 for r in pinks):
        pytest.skip("This database has a pink phone under 30,000")
    assert result.products == []
    raise_budget = next(r for r in result.relaxations if r.kind == "raise_budget")
    lowest = min(r.price for r in pinks)
    assert raise_budget.raise_to == lowest
    assert raise_budget.count == len(products_where(pinks, lambda r: r.price <= lowest))


def test_monthly_budget_raise_uses_sample_emi(db, rows):
    result = search(db, "samsung under 500/month")
    samsung = [r.price for r in rows if r.brand == "Samsung"]
    lowest_monthly = min(math.ceil(price / 12 / 10) * 10 for price in samsung)
    if lowest_monthly <= 500:
        pytest.skip("A Samsung fits 500 a month in this database")
    assert result.products == []
    assert result.effective_price and result.effective_price.basis == "monthly"
    raise_budget = next(r for r in result.relaxations if r.kind == "raise_budget")
    assert raise_budget.raise_to == lowest_monthly


def test_exchange_sample_never_goes_below_zero(db, rows):
    result = search(db, "iphone under 60000 with exchange")
    expected = products_where(rows, lambda r: r.brand == "Apple" and r.price > 8000 and r.price - 8000 <= 60000)
    assert set(slugs(result)) == expected


def test_zero_result_search_is_logged(db, rows):
    result = search(db, "samsung in pink", log=True)
    assert result.products == []
    row = db.execute(
        text("SELECT query, result_count, is_zero_result FROM search_events WHERE id = :id"),
        {"id": result.search_event_id},
    ).one()
    assert row == ("samsung in pink", 0, True)


# ---------------------------------------------------------------------------
# Multi-phone budget solver
# ---------------------------------------------------------------------------


def check_combos(result, rows: list[Row], size: int, budget: float, in_stock: bool = False) -> None:
    by_sku = {row.sku: row for row in rows}
    assert len(result.combos) <= 10
    remaining = [combo.remaining for combo in result.combos]
    assert remaining == sorted(remaining)
    for combo in result.combos:
        assert len(combo.items) == size
        assert len({item.slug for item in combo.items}) == size, "one of each phone"
        total = sum(by_sku[item.sku].price for item in combo.items)
        assert combo.total == pytest.approx(total)
        assert combo.total <= budget
        assert combo.remaining == pytest.approx(budget - total)
        for item in combo.items:
            assert item.price == by_sku[item.sku].price
            options = [r.price for r in rows if r.slug == item.slug and (r.stock > 0 or not in_stock)]
            assert item.price == min(options), "the cheapest matching option of each phone"
            if in_stock:
                assert by_sku[item.sku].stock > 0


def test_budget_solver_two_phones(db, rows):
    result = search(db, "2 phones under 1.5 lakh")
    assert result.special == "combo"
    assert result.combo_size == 2 and result.combo_budget == 150000
    check_combos(result, rows, 2, 150000)
    cheapest = sorted(min(r.price for r in rows if r.slug == slug) for slug in {r.slug for r in rows})
    assert bool(result.combos) == (sum(cheapest[:2]) <= 150000)


def test_budget_solver_caps_at_three(db, rows):
    result = search(db, "5 phones under 10 lakh")
    assert result.combo_size == 3
    assert result.note and "3 phones" in result.note
    check_combos(result, rows, 3, 1000000)


def test_budget_solver_in_stock_and_too_small(db, rows):
    result = search(db, "2 phones under 1 lakh in stock")
    check_combos(result, rows, 2, 100000, in_stock=True)
    if not result.combos:
        assert result.note and "No set of 2 phones" in result.note


# ---------------------------------------------------------------------------
# Upgrade mode, instant answers and strict mode
# ---------------------------------------------------------------------------


def test_upgrade_from_model(db, rows):
    base = [r for r in rows if r.name == "iPhone 15"]
    if not base:
        pytest.skip("iPhone 15 is not in this database")
    result = search(db, "upgrade from iphone 15")
    assert result.special == "upgrade"
    assert result.upgrade_from and result.upgrade_from.name == "iPhone 15"
    base_price = min(r.price for r in base)
    base_storage = max(r.storage_gb or 0 for r in base)
    assert "iPhone 15" not in names(result)
    for product in result.products:
        stocked = [r for r in rows if r.slug == product.slug and r.stock > 0]
        assert stocked, "upgrades are in stock"
        assert any(r.price > base_price or (r.storage_gb or 0) > base_storage for r in stocked)


@pytest.mark.parametrize(
    ("typed", "answer"),
    [("warranty", "warranty"), ("return policy", "returns"), ("emi", "emi"), ("help", "help")],
)
def test_instant_answers(db, typed, answer):
    result = search(db, typed)
    found = {item.id: item for item in result.instant_answers}
    assert answer in found
    assert "placeholder" in found[answer].placeholder.lower()


def test_instant_answer_in_suggestions(db):
    result = suggest(db, "warranty")
    assert [item.id for item in result.instant_answers][:1] == ["warranty"]


def test_combo_in_suggestions(db, rows):
    result = suggest(db, "2 phones under 1.5 lakh")
    assert result.special == "combo"
    check_combos(result, rows, 2, 150000)


def test_strict_mode_does_not_guess(db, rows):
    typo = search(db, "iphnoe", mode="strict")
    assert typo.products == [] and typo.corrected_query is None
    hinglish = search(db, "sasta samsung", mode="strict")
    assert hinglish.search_mode == "strict"
    assert hinglish.normalized_query is None


# ---------------------------------------------------------------------------
# Logging and the development-only X-ray
# ---------------------------------------------------------------------------


def test_logging_truncates_long_text(db):
    event_id = search_sql.log_search(
        db, query="q" * 500, normalized_query="n" * 500, corrected_query="c" * 500,
        result_count=3, search_mode="smart", source="spotlight",
    )
    assert event_id
    lengths = db.execute(
        text("SELECT length(query), length(normalized_query), length(corrected_query) FROM search_events WHERE id = :id"),
        {"id": event_id},
    ).one()
    assert tuple(lengths) == (100, 200, 200)


def test_click_logging_truncates_sku(db, rows):
    search_sql.log_click(
        db, query="iphone", normalized_query=None, slug=rows[0].slug, sku="Z" * 200,
        position=1, search_event_id=None,
    )
    stored = db.execute(text("SELECT sku FROM search_clicks ORDER BY id DESC LIMIT 1")).scalar_one()
    assert stored is None or len(stored) <= 64


def test_xray_hidden_without_dev_flag(db, dev_tools):
    dev_tools(False)
    result = search(db, "iphone", xray=True)
    assert result.query_time_ms is None
    assert all(info.xray is None for info in result.match_info.values())
    with pytest.raises(HTTPException) as error:
        search_insights(db=db, days=30)
    assert error.value.status_code == 404


def test_xray_needs_the_request_too(db, dev_tools):
    dev_tools(True)
    result = search(db, "iphone", xray=False)
    assert result.query_time_ms is None
    assert all(info.xray is None for info in result.match_info.values())


def test_xray_breakdown_with_dev_flag(db, dev_tools, pink):
    dev_tools(True)
    result = search(db, PINK_SKU, xray=True)
    assert result.query_time_ms is not None
    first = result.match_info[pink.slug].xray
    assert first.sku_boost > 0
    parts = first.tsvector_score + 0.6 * first.trgm_score + (0.15 if first.synonym_hit else 0) + first.sku_boost + first.name_match
    assert first.total_score == pytest.approx(parts, abs=0.01)
    others = [info.xray.total_score for slug, info in result.match_info.items() if slug != pink.slug and info.xray]
    assert all(first.total_score > score for score in others)
