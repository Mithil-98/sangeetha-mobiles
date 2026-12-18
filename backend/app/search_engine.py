"""
Search v2: puts the pieces together for the results page and Spotlight.

    normaliser -> special modes (upgrade, EMI, exchange, combo) -> smart
    search (existing) -> hybrid SQL ranking + exact SKU boost -> facets,
    constraint breaker, near matches with "why" tags -> instant answers ->
    anonymous logging -> dev-only X-ray

The existing smart search keeps deciding what matches; this module adds
ranking, counts and explanations around it, so earlier behaviour stays.
"""

import itertools
import re
import time
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app import pricing_samples, search_sql
from app.instant_answers import PLACEHOLDER, find_answers
from app.models import Product, ProductVariant
from app.query_normalizer import Normalized, normalize_query
from app.routers.catalogue import attach_availability
from app.search import words
from app.schemas import (
    ComboItemOut,
    ComboOut,
    EffectivePriceOut,
    FacetsOut,
    InstantAnswerOut,
    LinkOut,
    MatchInfoOut,
    ProductOut,
    RelaxationOut,
    SynonymHitOut,
    UpgradeFromOut,
    XrayOut,
)
from app.search_modes import Combo, Monthly, parse_combo, parse_exchange, parse_monthly, parse_upgrade
from app.smart_query import SmartQuery, Understood, format_inr, without

MAX_COMBOS = 10
MAX_RELAXED = 4
SPEC_NOTE = (
    "Upgrades are compared on price, storage, colours and stock only: camera, battery and "
    "performance specs aren't in the catalogue."
)

Match = tuple[Product, list[ProductVariant]]


# ---------------------------------------------------------------------------
# Page-address filters (the results page's filter panel)
# ---------------------------------------------------------------------------

_PRICE_BUCKETS = {"under-70k": (None, 69_999), "70k-1l": (70_000, 100_000), "over-1l": (100_001, None)}


@dataclass
class PageFilters:
    brands: list[str] = field(default_factory=list)
    storage: list[int] = field(default_factory=list)
    colours: list[str] = field(default_factory=list)
    price: str | None = None
    in_stock: bool = False
    stores: list[int] = field(default_factory=list)

    @classmethod
    def parse(cls, brand: str | None, storage: str | None, colour: str | None, price: str | None,
              stock: str | None, store: str | None) -> "PageFilters":
        def split(value: str | None) -> list[str]:
            return [part.strip() for part in (value or "").split(",") if part.strip()][:20]

        def ints(value: str | None) -> list[int]:
            return [int(part) for part in split(value) if part.isdigit() and 0 < int(part) < 100_000]

        return cls(
            brands=split(brand),
            storage=ints(storage),
            colours=split(colour),
            price=price if price in _PRICE_BUCKETS else None,
            in_stock=stock == "in",
            stores=ints(store),
        )

    def params_for(self, dimension: str) -> list[str]:
        return {
            "brand": ["brand"] if self.brands else [],
            "storage": ["storage"] if self.storage else [],
            "colour": ["colour"] if self.colours else [],
            "price": ["price"] if self.price else [],
            "stock": ["stock"] if self.in_stock else [],
            "store": ["store"] if self.stores else [],
        }[dimension]


def build_filters(smart: SmartQuery | None, page: PageFilters) -> search_sql.Filters:
    """Everything that narrows the search: what the query said plus the filter panel."""
    f = search_sql.Filters()
    if smart:
        f.brands |= {brand.lower() for brand in smart.brands}
        f.storage |= set(smart.storage_gb)
        f.colours |= {colour.lower() for colour in smart.colours}
        f.min_price = smart.min_price
        f.max_price = smart.max_price
        f.price_basis = smart.price_basis
        f.in_stock = smart.in_stock
        f.store_ids |= set(smart.store_ids)
        f.categories |= set(smart.categories)
    f.brands |= {brand.lower() for brand in page.brands}
    f.storage |= set(page.storage)
    f.colours |= {colour.lower() for colour in page.colours}
    if page.price:
        low, high = _PRICE_BUCKETS[page.price]
        if low is not None:
            f.min_price = max(f.min_price or 0, low)
        if high is not None and f.price_basis == "price":
            f.max_price = high if f.max_price is None else min(f.max_price, high)
    f.in_stock = f.in_stock or page.in_stock
    f.store_ids |= set(page.stores)
    return f


# ---------------------------------------------------------------------------
# Reading the query
# ---------------------------------------------------------------------------


@dataclass
class Reading:
    raw: str
    normalized: Normalized
    query: str  # what smart search reads (normalised)
    smart: SmartQuery | None
    monthly: Monthly | None = None
    exchange: bool = False
    combo: Combo | None = None
    upgrade_model: str | None = None

    @property
    def special(self) -> str | None:
        if self.upgrade_model:
            return "upgrade"
        if self.combo:
            return "combo"
        return None


def read_query(catalogue, raw: str, *, smart_mode: bool) -> Reading:
    normalized = normalize_query(raw, smart=smart_mode)
    query = normalized.text
    upgrade = parse_upgrade(query)
    if upgrade:
        return Reading(raw, normalized, query, None, upgrade_model=upgrade.model)
    monthly, working = parse_monthly(query)
    exchange_span, working = parse_exchange(working)
    combo, working = parse_combo(working)
    smart = catalogue.understand(working)
    if combo:
        smart.understood.append(Understood("combo", f"{combo.size} phones", combo.start, combo.end))
        smart.asked_for_phones = True
    if monthly:
        smart.max_price = monthly.amount
        smart.price_basis = "monthly"
        smart.understood.append(Understood("price", monthly.label, monthly.start, monthly.end))
    elif exchange_span:
        smart.price_basis = "exchange"
        smart.understood.append(Understood("exchange", "With exchange (sample)", *exchange_span))
    smart.understood.sort(key=lambda item: item.start)
    return Reading(raw, normalized, query, smart, monthly, bool(exchange_span), combo)


def extras(reading: Reading, *, mode: str) -> dict:
    """Fields every v2 response carries."""
    out: dict = {
        "search_mode": mode,
        "special": reading.special,
        "synonyms": [SynonymHitOut(typed=a, became=b) for a, b in reading.normalized.hits],
        "effective_price_rules": pricing_samples.rules(),
        "instant_answers": [
            InstantAnswerOut(
                id=answer.id, title=answer.title, body=answer.body, placeholder=PLACEHOLDER,
                links=[LinkOut(label=label, href=href) for label, href in answer.links],
            )
            for answer in find_answers(reading.raw)
        ],
    }
    if reading.normalized.changed:
        out["original_query"] = reading.raw
        out["normalized_query"] = reading.query
    smart = reading.smart
    if smart and smart.price_basis != "price" and smart.max_price is not None:
        basis = smart.price_basis
        label = (
            f"Sample EMI under {format_inr(int(smart.max_price))}/month ({pricing_samples.EMI_MONTHS} months, 0%)"
            if basis == "monthly"
            else f"Under {format_inr(int(smart.max_price))} after a sample ₹8,000 exchange"
        )
        out["effective_price"] = EffectivePriceOut(basis=basis, amount=smart.max_price, label=label)
    return out


# ---------------------------------------------------------------------------
# Ranking
# ---------------------------------------------------------------------------


def rank_matches(db: Session, matches: list[Match], text_query: str, *, synonym_hit: bool, smart_mode: bool,
                 keep_order: bool) -> tuple[list[Match], dict[int, search_sql.Score]]:
    """
    Orders matches by the hybrid score. The existing word matcher's order
    counts as name_match, so its judgement is kept and refined, not lost.
    With keep_order (an explicit sort, e.g. cheapest first) only scores are
    worked out.
    """
    scores = search_sql.hybrid_scores(db, text_query, synonym_hit=synonym_hit, fuzzy=smart_mode) if text_query else {}
    count = len(matches)
    for index, (product, _variants) in enumerate(matches):
        score = scores.setdefault(product.id, search_sql.Score(product_id=product.id, synonym_hit=synonym_hit))
        score.name_match = round(0.5 * (count - index) / count, 4) if count else 0.0
    if not keep_order and text_query:
        matches = sorted(matches, key=lambda match: -scores[match[0].id].total)
    return matches, scores


def fuzzy_extra(catalogue, scores: dict[int, search_sql.Score], have: set[int], smart: SmartQuery | None,
                text: str = "") -> list[Match]:
    """
    Products the SQL ranker found that the word matcher didn't (typos,
    partial SKUs). A model number typed must be in the name: "iphone 18"
    finds no phone rather than every iPhone.
    """
    numbers = set(re.findall(r"\b\d{1,3}\b", text))
    # Words typed exactly as the catalogue spells them must be in the name:
    # "iphone" is not a typo for "Phone (3a)". Typos aren't catalogue words,
    # so they still get the fuzzy help.
    exact = {word for word in words(text) if word in catalogue.product_words and not word.isdigit()}
    extra: list[Match] = []
    for item in catalogue.products:
        product = item.key
        if numbers and not numbers <= set(re.findall(r"\d+", product.name)):
            continue
        if exact and not exact <= set(words(f"{product.brand} {product.name}")):
            continue
        score = scores.get(product.id)
        if not score or product.id in have or not score.is_match:
            continue
        if smart and smart.brands and product.brand not in smart.brands:
            continue
        variants = [v for v in product.variants if smart is None or smart.accepts(v)]
        if variants:
            extra.append((product, variants))
    return sorted(extra, key=lambda match: -scores[match[0].id].total)


def xray_of(score: search_sql.Score | None) -> XrayOut | None:
    if not score:
        return None
    return XrayOut(
        tsvector_score=score.tsvector,
        trgm_score=score.trgm,
        synonym_hit=score.synonym_hit,
        sku_boost=score.sku_boost,
        name_match=score.name_match,
        total_score=round(score.total, 4),
    )


# ---------------------------------------------------------------------------
# Upgrade
# ---------------------------------------------------------------------------


def upgrade_results(db: Session, catalogue, model: str) -> tuple[UpgradeFromOut | None, list[Match], dict[str, list[str]], str]:
    (found, _b, _c), _corrected = catalogue.search(model, (1, 0, 0))
    if not found:
        return None, [], {}, f"\u201c{model}\u201d isn't in the catalogue, so there's nothing to compare an upgrade against."
    base: Product = found[0].key
    products = attach_availability(db, [item.key for item in catalogue.products])
    base_price = min(float(v.price) for v in base.variants)
    base_storage = max((v.storage_gb or 0) for v in base.variants) or None
    base_colours = len({(v.color_name or "").lower() for v in base.variants})
    base_name = f"{base.brand} {base.name}"
    matches: list[Match] = []
    tags: dict[str, list[str]] = {}
    for product in products:
        if product.id == base.id:
            continue
        in_stock = [v for v in product.variants if v.available > 0]
        if not in_stock:
            continue
        price = min(float(v.price) for v in in_stock)
        storage = max((v.storage_gb or 0) for v in in_stock) or None
        more_storage = bool(storage and base_storage and storage > base_storage)
        if price <= base_price and not more_storage:
            continue
        product_tags = []
        diff = price - base_price
        if diff > 0:
            product_tags.append(f"{format_inr(round(diff))} more than {base_name}")
        else:
            product_tags.append(f"{format_inr(round(-diff))} less than {base_name}")
        if more_storage:
            product_tags.append(f"Up to {_storage(storage)} (vs {_storage(base_storage)})")
        colours = len({(v.color_name or "").lower() for v in in_stock})
        if colours > base_colours:
            product_tags.append(f"{colours} colours in stock")
        matches.append((product, in_stock))
        tags[product.slug] = product_tags
    matches.sort(key=lambda match: min(float(v.price) for v in match[1]))
    upgrade_from = UpgradeFromOut(
        slug=base.slug, brand=base.brand, name=base.name, from_price=base_price,
        max_storage_gb=base_storage, colour_count=base_colours,
    )
    return upgrade_from, matches, tags, SPEC_NOTE


def _storage(size: int | None) -> str:
    if not size:
        return "?"
    return f"{size // 1024} TB" if size >= 1024 and size % 1024 == 0 else f"{size} GB"


# ---------------------------------------------------------------------------
# Multi-phone budget solver
# ---------------------------------------------------------------------------


def solve_combos(cheapest: list[search_sql.Cheapest], products: dict[int, Product], size: int,
                 budget: float, limit: int = MAX_COMBOS) -> list[ComboOut]:
    """
    Every set of `size` different phones (each at its cheapest matching
    option) whose total is within the budget, closest to the budget first,
    then the bigger saving on MRP. Pure arithmetic on real prices.
    """
    options = [item for item in cheapest if item.price <= budget]
    found = []
    for combo in itertools.combinations(options, size):
        total = round(sum(item.price for item in combo), 2)
        if total <= budget:
            savings = round(sum(item.mrp - item.price for item in combo), 2)
            found.append((budget - total, -savings, combo, total, savings))
    found.sort(key=lambda entry: (entry[0], entry[1], [item.product_id for item in entry[2]]))
    out = []
    for remaining, _neg, combo, total, savings in found[:limit]:
        out.append(
            ComboOut(
                items=[
                    ComboItemOut(
                        slug=products[item.product_id].slug, brand=products[item.product_id].brand,
                        name=products[item.product_id].name, sku=item.sku, color_name=item.color_name,
                        color_hex=item.color_hex, storage_gb=item.storage_gb, price=item.price, mrp=item.mrp,
                    )
                    for item in sorted(combo, key=lambda item: -item.price)
                ],
                total=total,
                remaining=round(remaining, 2),
                savings=savings,
            )
        )
    return out


def combos_for(db: Session, catalogue, reading: Reading) -> tuple[list[ComboOut], float | None, str | None]:
    smart = reading.smart
    combo = reading.combo
    if not smart or not combo:
        return [], None, None
    if smart.max_price is None or smart.price_basis != "price":
        return [], None, f"Add a total budget to find {combo.size} phones that fit it, e.g. \u201c{combo.size} phones under 1.5 lakh\u201d."
    budget = float(smart.max_price)
    f = build_filters(smart, PageFilters()).without("price")
    ids = None
    if smart.text:
        (found, _b, _c), _corrected = catalogue.search(smart.text, (60, 0, 0))
        ids = [item.key.id for item in found]
    cheapest = search_sql.cheapest_matching(db, ids, f)
    products = {item.key.id: item.key for item in catalogue.products}
    cheapest = [item for item in cheapest if item.product_id in products]
    note = None
    if combo.asked > combo.size:
        note = f"Showing sets of {combo.size} phones: the most that can be compared side by side."
    found = solve_combos(cheapest, products, combo.size, budget)
    if not found and len(cheapest) >= combo.size:
        lowest = round(sum(sorted(item.price for item in cheapest)[: combo.size]), 2)
        note = (
            f"No set of {combo.size} phones fits {format_inr(budget)}. "
            f"The cheapest {combo.size} matching phones cost {format_inr(lowest)} together."
        )
    elif not found:
        note = f"Fewer than {combo.size} phones match this search, so there is no set to show."
    return found, budget, note


# ---------------------------------------------------------------------------
# Constraint breaker and near matches
# ---------------------------------------------------------------------------

_DIMENSION_KINDS = {"brand": "brand", "storage": "storage", "colour": "colour", "price": "price", "stock": "stock", "store": "store"}


def relaxations_for(db: Session, ids: list[int] | None, f: search_sql.Filters, reading: Reading,
                    page: PageFilters) -> list[RelaxationOut]:
    """Single-rule escapes for a zero-result search, with exact counts from PostgreSQL."""
    smart = reading.smart
    out: list[RelaxationOut] = []
    for relaxed in search_sql.breaker(db, ids, f):
        dimension = relaxed.dimension
        parts = [item for item in (smart.understood if smart else []) if item.kind == _DIMENSION_KINDS[dimension]
                 or (dimension == "price" and item.kind == "exchange")]
        query = reading.query
        for item in sorted(parts, key=lambda item: item.start, reverse=True):
            query = without(query, item) if item in parts else query
        params = page.params_for(dimension)
        if dimension == "price" and relaxed.raise_to is not None:
            new_budget = int(relaxed.raise_to + 0.999)
            suffix = f"under {new_budget}/month" if f.price_basis == "monthly" else f"under {new_budget}"
            if f.price_basis == "exchange":
                suffix = f"with exchange under {new_budget}"
            label = (
                f"{format_inr(new_budget)}/month" if f.price_basis == "monthly" else format_inr(new_budget)
            )
            out.append(RelaxationOut(
                label=label, query=" ".join(f"{query} {suffix}".split()), count=relaxed.count,
                kind="raise_budget", dimension="price", remove_params=params, raise_to=new_budget,
            ))
            continue
        label = ", ".join(item.label for item in parts) or _page_label(dimension, page)
        out.append(RelaxationOut(
            label=label, query=" ".join(query.split()), count=relaxed.count, kind="drop",
            dimension=dimension, remove_params=params,
        ))
    return out


def _page_label(dimension: str, page: PageFilters) -> str:
    if dimension == "brand":
        return ", ".join(page.brands)
    if dimension == "storage":
        return ", ".join(_storage(size) for size in page.storage)
    if dimension == "colour":
        return ", ".join(page.colours)
    if dimension == "stock":
        return "In stock"
    if dimension == "store":
        return "Store"
    if dimension == "price":
        return {"under-70k": "Under ₹70,000", "70k-1l": "₹70,000 – ₹1,00,000", "over-1l": "Over ₹1,00,000"}.get(
            page.price or "", "Price")
    return dimension


def near_matches(candidates: list[Product], smart: SmartQuery, have: set[int]) -> list[tuple[Product, list[ProductVariant], list[str]]]:
    """
    Smart mode: products that miss exactly one rule of the query, with a
    tag saying what matched and what didn't ("Matched 256 GB — ₹4,000 above
    budget"). Never shown in Strict mode.
    """
    checks = []
    if smart.max_price is not None:
        checks.append("price")
    if smart.storage_gb:
        checks.append("storage")
    if smart.colours:
        checks.append("colour")
    if smart.in_stock:
        checks.append("stock")
    if not checks:
        return []
    matched_labels = [item.label for item in smart.understood if item.kind in ("storage", "colour", "brand", "stock")]
    out = []
    for product in candidates:
        if product.id in have:
            continue
        for skip in checks:
            variants = [v for v in product.variants if _accepts_except(smart, v, skip)]
            if not variants:
                continue
            best = min(variants, key=lambda v: float(v.price))
            kept = [label for label in matched_labels if not _label_is(skip, label, smart)]
            prefix = f"Matched {', '.join(kept)} — " if kept else ""
            if skip == "price":
                from app.smart_query import effective_price

                over = effective_price(best, smart.price_basis) - float(smart.max_price)
                unit = "/month" if smart.price_basis == "monthly" else ""
                reason = f"{format_inr(round(over))}{unit} above budget"
            elif skip == "storage":
                reason = f"in {_storage(best.storage_gb)}, not {', '.join(_storage(s) for s in sorted(smart.storage_gb))}"
            elif skip == "colour":
                reason = f"in {best.color_name}, not {', '.join(sorted(smart.colours))}"
            else:
                reason = "not in stock right now"
            out.append((product, variants, [f"{prefix}{reason}"]))
            break
        if len(out) >= MAX_RELAXED:
            break
    return out


def _label_is(skip: str, label: str, smart: SmartQuery) -> bool:
    kinds = {item.label: item.kind for item in smart.understood}
    return kinds.get(label) == skip


def _accepts_except(smart: SmartQuery, variant: ProductVariant, skip: str) -> bool:
    from dataclasses import replace

    relaxed = replace(
        smart,
        max_price=None if skip == "price" else smart.max_price,
        min_price=None if skip == "price" else smart.min_price,
        storage_gb=set() if skip == "storage" else smart.storage_gb,
        colours=set() if skip == "colour" else smart.colours,
        in_stock=False if skip == "stock" else smart.in_stock,
    )
    return relaxed.accepts(variant)


# ---------------------------------------------------------------------------
# Output helpers
# ---------------------------------------------------------------------------


def product_out(product: Product, variants: list[ProductVariant]) -> ProductOut:
    out = ProductOut.model_validate(product)
    keep = {variant.id for variant in variants}
    out.variants = [variant for variant in out.variants if variant.id in keep]
    return out


def facets_out(db: Session, ids: list[int] | None, f: search_sql.Filters) -> FacetsOut:
    return FacetsOut.model_validate(search_sql.facet_counts(db, ids, f))


def match_info(slugs_tags: dict[str, list[str]], scores: dict[int, search_sql.Score], products: list[Product],
               *, xray: bool, sku: str | None = None, sku_product: int | None = None,
               relaxed: set[str] | None = None) -> dict[str, MatchInfoOut]:
    out: dict[str, MatchInfoOut] = {}
    for product in products:
        score = scores.get(product.id)
        tags = list(slugs_tags.get(product.slug, []))
        matched_sku = sku if sku_product == product.id else None
        if matched_sku:
            tags.insert(0, f"Exact SKU match: {matched_sku}")
        elif score and score.tsvector == 0 and score.trgm >= search_sql.TRGM_MATCH and score.name_match == 0:
            tags.append("Close spelling match")
        out[product.slug] = MatchInfoOut(
            tags=tags,
            relaxed=bool(relaxed and product.slug in relaxed),
            matched_sku=matched_sku,
            xray=xray_of(score) if xray else None,
        )
    return out


class Timer:
    def __init__(self) -> None:
        self.start = time.perf_counter()

    def ms(self) -> float:
        return round((time.perf_counter() - self.start) * 1000, 2)
