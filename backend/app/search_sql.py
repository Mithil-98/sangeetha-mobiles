"""
The PostgreSQL side of search (needs migration 004).

- hybrid_scores: full-text rank (tsvector) + typo-tolerant similarity
  (pg_trgm) + synonym hit + exact-SKU boost, per product.
- Filters and their SQL: brand, storage, colour (case-insensitive: pink =
  Pink), price (plain, sample EMI per month or after sample exchange),
  in stock, in stock at chosen stores.
- facet_counts: how many products each filter option would show, counted
  against all the OTHER active filters.
- breaker: exact single-rule relaxation counts for a search that found
  nothing, and the smallest budget that would find something.
- cheapest_matching: each product's cheapest matching variant, for the
  multi-phone budget solver.
- Anonymous analytics: log a search or a click, popular searches, and the
  dev-only insights summary.

Everything is read with parameterised SQL. The only writes are the two log
inserts; stock and the catalogue are never changed.
"""

import re
from dataclasses import dataclass, field, replace

from sqlalchemy import text
from sqlalchemy.orm import Session

from app import pricing_samples

# Column sizes in search_events / search_clicks: text is cut to fit, so a
# long search never makes logging fail.
QUERY_MAX = 100
NORMALIZED_MAX = 200
SKU_MAX = 64

SKU_FORMAT = re.compile(r"^[A-Z0-9]+(?:-[A-Z0-9]+){2,}$")

# Weights for the combined score (see hybrid_scores).
W_TSVECTOR = 1.0
W_TRGM = 0.6
W_SYNONYM = 0.15
SKU_BOOST = 10.0
# Similarity a name needs to count as a fuzzy match on its own.
TRGM_MATCH = 0.3


def _cut(value: str | None, size: int) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value[:size] if value else None


# ---------------------------------------------------------------------------
# Hybrid ranking
# ---------------------------------------------------------------------------


@dataclass
class Score:
    product_id: int
    tsvector: float = 0.0
    trgm: float = 0.0
    synonym_hit: bool = False
    sku_boost: float = 0.0
    name_match: float = 0.0  # from the existing word matcher, when it matched

    @property
    def total(self) -> float:
        return (
            W_TSVECTOR * self.tsvector
            + W_TRGM * self.trgm
            + (W_SYNONYM if self.synonym_hit else 0.0)
            + self.sku_boost
            + self.name_match
        )

    @property
    def is_match(self) -> bool:
        return self.tsvector > 0 or self.trgm >= TRGM_MATCH or self.sku_boost > 0


def _prefix_tsquery(query: str) -> str:
    """"galaxy s25" -> "galaxy:* & s25:*" (only letters and digits kept)."""
    tokens = re.findall(r"[a-z0-9]+", query.lower())
    return " & ".join(f"{token}:*" for token in tokens[:12])


def hybrid_scores(db: Session, query: str, *, synonym_hit: bool = False, fuzzy: bool = True) -> dict[int, Score]:
    """
    Scores every active product against the text. Exact SKUs (any case)
    get SKU_BOOST, which puts them first. With fuzzy=False (Strict mode)
    trigram similarity is not used.
    """
    text_query = query.strip().lower()
    if not text_query:
        return {}
    tsq = _prefix_tsquery(text_query)
    sku = query.strip().upper()
    rows = db.execute(
        text(
            """
            SELECT p.id,
                   CASE WHEN :tsq = '' THEN 0
                        ELSE greatest(
                            ts_rank_cd(p.search_tsv, to_tsquery('simple', :tsq)),
                            coalesce((SELECT max(ts_rank_cd(v.search_tsv, to_tsquery('simple', :tsq)))
                                      FROM product_variants v
                                      WHERE v.product_id = p.id AND v.is_active), 0)
                        ) END AS ts,
                   greatest(similarity(lower(p.brand || ' ' || p.name), :q),
                            word_similarity(:q, lower(p.brand || ' ' || p.name))) AS trgm,
                   EXISTS (SELECT 1 FROM product_variants v
                           WHERE v.product_id = p.id AND v.is_active AND v.sku = :sku) AS sku_exact
            FROM products p
            JOIN categories c ON c.id = p.category_id
            WHERE p.is_active AND c.is_active
            """
        ),
        {"tsq": tsq, "q": text_query, "sku": sku},
    ).all()
    scores: dict[int, Score] = {}
    for product_id, ts, trgm, sku_exact in rows:
        scores[product_id] = Score(
            product_id=product_id,
            tsvector=round(float(ts), 4),
            trgm=round(float(trgm), 4) if fuzzy else 0.0,
            synonym_hit=synonym_hit,
            sku_boost=SKU_BOOST if sku_exact else 0.0,
        )
    return scores


def find_sku(db: Session, query: str) -> tuple[int, int, str] | None:
    """(product id, variant id, SKU) if the whole query is an active SKU, any case."""
    candidate = query.strip().upper()
    if not SKU_FORMAT.match(candidate):
        return None
    row = db.execute(
        text(
            """
            SELECT v.product_id, v.id, v.sku FROM product_variants v
            JOIN products p ON p.id = v.product_id
            WHERE v.sku = :sku AND v.is_active AND p.is_active
            """
        ),
        {"sku": candidate},
    ).first()
    return (row[0], row[1], row[2]) if row else None


# ---------------------------------------------------------------------------
# Filters
# ---------------------------------------------------------------------------

DIMENSIONS = ("brand", "storage", "colour", "price", "stock", "store")


@dataclass
class Filters:
    brands: set[str] = field(default_factory=set)  # lower case
    storage: set[int] = field(default_factory=set)
    colours: set[str] = field(default_factory=set)  # lower case: pink = Pink
    min_price: float | None = None
    max_price: float | None = None
    # How max_price is meant: the price itself, the sample EMI per month,
    # or the price after the sample exchange.
    price_basis: str = "price"  # "price" | "monthly" | "exchange"
    in_stock: bool = False
    store_ids: set[int] = field(default_factory=set)
    # Category slugs the search is limited to. Not a facet: never relaxed.
    categories: set[str] = field(default_factory=set)

    def active(self) -> list[str]:
        out = []
        if self.brands:
            out.append("brand")
        if self.storage:
            out.append("storage")
        if self.colours:
            out.append("colour")
        if self.min_price is not None or self.max_price is not None:
            out.append("price")
        if self.in_stock:
            out.append("stock")
        if self.store_ids:
            out.append("store")
        return out

    def without(self, dimension: str) -> "Filters":
        if dimension == "brand":
            return replace(self, brands=set())
        if dimension == "storage":
            return replace(self, storage=set())
        if dimension == "colour":
            return replace(self, colours=set())
        if dimension == "price":
            return replace(self, min_price=None, max_price=None, price_basis="price")
        if dimension == "stock":
            return replace(self, in_stock=False)
        if dimension == "store":
            return replace(self, store_ids=set())
        return self


def _effective_price_sql(basis: str) -> str:
    if basis == "monthly":
        return (
            f"(ceil(v.price / {pricing_samples.EMI_MONTHS} / {pricing_samples.EMI_ROUND_TO})"
            f" * {pricing_samples.EMI_ROUND_TO})"
        )
    if basis == "exchange":
        cats = ", ".join(f"'{slug}'" for slug in sorted(pricing_samples.EXCHANGE_CATEGORIES))
        return (
            f"(CASE WHEN v.price > {pricing_samples.EXCHANGE_MIN_PRICE} AND c.slug IN ({cats})"
            f" THEN v.price - {pricing_samples.EXCHANGE_FLAT} ELSE v.price END)"
        )
    return "v.price"


_IN_STOCK_SQL = """EXISTS (SELECT 1 FROM inventory i JOIN stores s ON s.id = i.store_id AND s.is_active
                           WHERE i.variant_id = v.id AND i.quantity_available > 0{extra})"""


def _conditions(f: Filters, params: dict, *, skip: str | None = None) -> list[str]:
    where = []
    if f.brands and skip != "brand":
        where.append("lower(p.brand) = ANY(:f_brands)")
        params["f_brands"] = sorted(f.brands)
    if f.storage and skip != "storage":
        where.append("v.storage_gb = ANY(:f_storage)")
        params["f_storage"] = sorted(f.storage)
    if f.colours and skip != "colour":
        where.append("lower(v.color_name) = ANY(:f_colours)")
        params["f_colours"] = sorted(f.colours)
    if skip != "price":
        price = _effective_price_sql(f.price_basis)
        if f.max_price is not None:
            where.append(f"{price} <= :f_max_price")
            params["f_max_price"] = f.max_price
        if f.min_price is not None:
            where.append("v.price >= :f_min_price")
            params["f_min_price"] = f.min_price
    if f.in_stock and skip != "stock":
        where.append(_IN_STOCK_SQL.format(extra=""))
    if f.categories:
        where.append("c.slug = ANY(:f_categories)")
        params["f_categories"] = sorted(f.categories)
    if f.store_ids and skip != "store":
        where.append(_IN_STOCK_SQL.format(extra=" AND i.store_id = ANY(:f_stores)"))
        params["f_stores"] = sorted(f.store_ids)
    return where


_BASE_FROM = """
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
    JOIN categories c ON c.id = p.category_id
"""


def _base_where(ids: list[int] | None, params: dict) -> list[str]:
    where = ["v.is_active", "p.is_active", "c.is_active"]
    if ids is not None:
        where.append("p.id = ANY(:ids)")
        params["ids"] = ids
    return where


def count_products(db: Session, ids: list[int] | None, f: Filters, *, skip: str | None = None) -> int:
    params: dict = {}
    where = _base_where(ids, params) + _conditions(f, params, skip=skip)
    return int(
        db.execute(text(f"SELECT count(DISTINCT p.id) {_BASE_FROM} WHERE {' AND '.join(where)}"), params).scalar_one()
    )


def matching_product_ids(db: Session, ids: list[int] | None, f: Filters) -> set[int]:
    params: dict = {}
    where = _base_where(ids, params) + _conditions(f, params)
    rows = db.execute(text(f"SELECT DISTINCT p.id {_BASE_FROM} WHERE {' AND '.join(where)}"), params).all()
    return {row[0] for row in rows}


# ---------------------------------------------------------------------------
# Facet counts
# ---------------------------------------------------------------------------


def facet_counts(db: Session, ids: list[int] | None, f: Filters) -> dict:
    """
    For each filter, how many products every option would show, with all
    the other active filters applied (so choosing it never surprises).
    Colours are grouped case-insensitively.
    """

    def grouped(select_key: str, select_label: str, skip: str) -> list[dict]:
        params: dict = {}
        where = _base_where(ids, params) + _conditions(f, params, skip=skip)
        rows = db.execute(
            text(
                f"""
                SELECT {select_key} AS key, {select_label} AS label, count(DISTINCT p.id) AS n
                {_BASE_FROM}
                WHERE {' AND '.join(where)} AND {select_key} IS NOT NULL
                GROUP BY {select_key}
                ORDER BY {select_key}
                """
            ),
            params,
        ).all()
        return [{"value": str(key), "label": str(label), "count": int(n)} for key, label, n in rows]

    # Every option that exists for these products, so zero-count ones can be shown dimmed.
    def every(select_key: str, select_label: str) -> list[dict]:
        params: dict = {}
        where = _base_where(ids, params)
        rows = db.execute(
            text(
                f"SELECT DISTINCT {select_key}, {select_label} {_BASE_FROM} "
                f"WHERE {' AND '.join(where)} AND {select_key} IS NOT NULL"
            ),
            params,
        ).all()
        return [{"value": str(key), "label": str(label), "count": 0} for key, label in rows]

    def merge(all_options: list[dict], counted: list[dict]) -> list[dict]:
        counts = {item["value"]: item for item in counted}
        seen: dict[str, dict] = {}
        for item in all_options:
            seen.setdefault(item["value"], counts.get(item["value"], item))
        return sorted(seen.values(), key=lambda item: item["label"].lower())

    brands = merge(every("lower(p.brand)", "p.brand"), grouped("lower(p.brand)", "min(p.brand)", "brand"))
    storage = merge(every("v.storage_gb", "v.storage_gb"), grouped("v.storage_gb", "v.storage_gb", "storage"))
    storage.sort(key=lambda item: int(item["value"]))
    colours = merge(
        every("lower(v.color_name)", "initcap(lower(v.color_name))"),
        grouped("lower(v.color_name)", "min(v.color_name)", "colour"),
    )
    stock_filters = f.without("stock")
    in_stock = count_products(db, ids, replace(stock_filters, in_stock=True))
    total = count_products(db, ids, stock_filters)
    return {
        "brands": brands,
        "storage": storage,
        "colours": colours,
        "in_stock": {"count": in_stock, "total": total},
    }


# ---------------------------------------------------------------------------
# Constraint breaker
# ---------------------------------------------------------------------------


@dataclass
class Relaxed:
    dimension: str
    count: int
    raise_to: float | None = None  # for price: the smallest budget that finds something


def breaker(db: Session, ids: list[int] | None, f: Filters) -> list[Relaxed]:
    """
    For a search whose filters found nothing: how many products each single
    rule would find if dropped, and for a budget, the smallest budget that
    finds at least one, with how many it finds. Exact counts from SQL.
    """
    out: list[Relaxed] = []
    for dimension in f.active():
        if dimension == "price" and f.max_price is not None:
            params: dict = {}
            where = _base_where(ids, params) + _conditions(f, params, skip="price")
            if f.min_price is not None:
                where.append("v.price >= :f_min_price")
                params["f_min_price"] = f.min_price
            price = _effective_price_sql(f.price_basis)
            lowest = db.execute(
                text(f"SELECT min({price}) {_BASE_FROM} WHERE {' AND '.join(where)}"), params
            ).scalar_one()
            if lowest is not None and float(lowest) > f.max_price:
                raised = replace(f, max_price=float(lowest))
                out.append(Relaxed("price", count_products(db, ids, raised), raise_to=float(lowest)))
            continue
        count = count_products(db, ids, f, skip=dimension)
        if count:
            out.append(Relaxed(dimension, count))
    return out


# ---------------------------------------------------------------------------
# Multi-phone budget solver: cheapest matching variant per product
# ---------------------------------------------------------------------------


@dataclass
class Cheapest:
    product_id: int
    variant_id: int
    sku: str
    price: float
    mrp: float
    color_name: str | None
    color_hex: str | None
    storage_gb: int | None


def cheapest_matching(db: Session, ids: list[int] | None, f: Filters) -> list[Cheapest]:
    """Each product's cheapest active variant that matches the filters (real prices)."""
    params: dict = {}
    where = _base_where(ids, params) + _conditions(f, params)
    rows = db.execute(
        text(
            f"""
            SELECT DISTINCT ON (p.id) p.id, v.id, v.sku, v.price, v.mrp, v.color_name, v.color_hex, v.storage_gb
            {_BASE_FROM}
            WHERE {' AND '.join(where)}
            ORDER BY p.id, v.price, v.id
            """
        ),
        params,
    ).all()
    return [
        Cheapest(r[0], r[1], r[2], float(r[3]), float(r[4]), r[5], r[6], r[7])
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Anonymous analytics
# ---------------------------------------------------------------------------


def log_search(
    db: Session,
    *,
    query: str,
    normalized_query: str,
    corrected_query: str | None,
    result_count: int,
    search_mode: str,
    source: str,
) -> int | None:
    """Logs one search. Never raises: a logging problem must not break search."""
    q = _cut(query, QUERY_MAX)
    normalized = _cut(normalized_query, NORMALIZED_MAX) or (q[:NORMALIZED_MAX] if q else None)
    if not q or not normalized:
        return None
    try:
        with db.begin_nested():
            event_id = db.execute(
                text(
                    """
                    INSERT INTO search_events
                        (query, normalized_query, corrected_query, result_count, search_mode, source)
                    VALUES (:q, :n, :c, :r, :m, :s)
                    RETURNING id
                    """
                ),
                {
                    "q": q,
                    "n": normalized,
                    "c": _cut(corrected_query, NORMALIZED_MAX),
                    "r": max(0, int(result_count)),
                    "m": search_mode if search_mode in ("smart", "strict") else "smart",
                    "s": source if source in ("results_page", "spotlight") else "results_page",
                },
            ).scalar_one()
        db.commit()
        return int(event_id)
    except Exception:  # noqa: BLE001 - logging is best effort
        db.rollback()
        return None


def log_click(
    db: Session,
    *,
    query: str,
    normalized_query: str | None,
    slug: str,
    sku: str | None,
    position: int,
    search_event_id: int | None,
) -> bool:
    q = _cut(query, QUERY_MAX)
    if not q or not 1 <= position <= 500:
        return False
    try:
        with db.begin_nested():
            row = db.execute(
                text("SELECT id FROM products WHERE slug = :slug AND is_active"), {"slug": slug}
            ).first()
            if not row:
                return False
            product_id = row[0]
            cut_sku = _cut(sku.upper() if sku else None, SKU_MAX)
            variant_id = None
            if cut_sku:
                variant_id = db.execute(
                    text("SELECT id FROM product_variants WHERE sku = :sku AND product_id = :p"),
                    {"sku": cut_sku, "p": product_id},
                ).scalar()
            event_id = None
            if search_event_id:
                event_id = db.execute(
                    text("SELECT id FROM search_events WHERE id = :id"), {"id": search_event_id}
                ).scalar()
            db.execute(
                text(
                    """
                    INSERT INTO search_clicks
                        (search_event_id, query, normalized_query, product_id, variant_id, sku, result_position)
                    VALUES (:e, :q, :n, :p, :v, :sku, :pos)
                    """
                ),
                {
                    "e": event_id,
                    "q": q,
                    "n": _cut(normalized_query, NORMALIZED_MAX) or q[:NORMALIZED_MAX],
                    "p": product_id,
                    "v": variant_id,
                    "sku": cut_sku if variant_id else None,
                    "pos": position,
                },
            )
        db.commit()
        return True
    except Exception:  # noqa: BLE001
        db.rollback()
        return False


def popular_searches(db: Session, *, limit: int = 6, days: int = 30, min_count: int = 2) -> list[dict]:
    """Searches people really made recently that found something (real logs only)."""
    rows = db.execute(
        text(
            """
            SELECT normalized_query, count(*) AS n
            FROM search_events
            WHERE NOT is_zero_result AND created_at >= now() - make_interval(days => :days)
            GROUP BY normalized_query
            HAVING count(*) >= :min_count
            ORDER BY n DESC, normalized_query
            LIMIT :limit
            """
        ),
        {"days": days, "min_count": min_count, "limit": limit},
    ).all()
    return [{"query": row[0], "count": int(row[1])} for row in rows]


def insights(db: Session, *, days: int = 30, limit: int = 10) -> dict:
    """Read-only summaries of the anonymous logs, for the dev insights page."""
    p = {"days": days, "limit": limit}
    window = "created_at >= now() - make_interval(days => :days)"

    def rows(sql: str):
        return db.execute(text(sql), p).all()

    top = rows(
        f"""SELECT normalized_query, count(*), round(avg(result_count), 1)
            FROM search_events WHERE {window}
            GROUP BY normalized_query ORDER BY count(*) DESC, normalized_query LIMIT :limit"""
    )
    zero = rows(
        f"""SELECT normalized_query, count(*), max(created_at)
            FROM search_events WHERE is_zero_result AND {window}
            GROUP BY normalized_query ORDER BY count(*) DESC, normalized_query LIMIT :limit"""
    )
    typos = rows(
        f"""SELECT query, corrected_query, count(*)
            FROM search_events WHERE corrected_query IS NOT NULL AND {window}
            GROUP BY query, corrected_query ORDER BY count(*) DESC, query LIMIT :limit"""
    )
    positions = rows(
        f"""SELECT result_position, count(*) FROM search_clicks WHERE {window}
            GROUP BY result_position ORDER BY result_position LIMIT 20"""
    )
    totals = db.execute(
        text(
            f"""SELECT (SELECT count(*) FROM search_events WHERE {window}),
                       (SELECT count(*) FROM search_events WHERE is_zero_result AND {window}),
                       (SELECT count(*) FROM search_clicks WHERE {window})"""
        ),
        p,
    ).one()
    return {
        "days": days,
        "searches": int(totals[0]),
        "zero_result_searches": int(totals[1]),
        "clicks": int(totals[2]),
        "top_searches": [{"query": r[0], "count": int(r[1]), "avg_results": float(r[2])} for r in top],
        "zero_result": [{"query": r[0], "count": int(r[1]), "last_seen": r[2].isoformat()} for r in zero],
        "typo_corrections": [{"query": r[0], "corrected": r[1], "count": int(r[2])} for r in typos],
        "clicked_positions": [{"position": int(r[0]), "count": int(r[1])} for r in positions],
    }
