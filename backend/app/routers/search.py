"""
Search endpoints: live suggestions while typing, and the full results page.

Reads only active products, variants and categories. Every price, colour,
storage size and stock figure comes straight from the database.

Both understand smart searches ("Samsung under ₹1,30,000 in stock"): see
app/smart_query.py. Plain searches ("galaxy") work exactly as before.
"""

from collections import Counter
from dataclasses import dataclass
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import pricing_samples, search_sql
from app import search_engine as engine
from app.query_normalizer import normalize_query
from app.config import get_settings
from app.database import get_db
from app.models import Category, Product, ProductVariant, Store
from app.routers.catalogue import attach_availability
from app.schemas import (
    BrandSuggestion,
    CategorySuggestion,
    ProductOut,
    PopularSearchOut,
    ProductSuggestion,
    RelaxationOut,
    RelaxedMatchOut,
    SearchClickIn,
    SearchResultsOut,
    SearchSuggestionsOut,
    UnderstoodOut,
)
from app.search import compact, Searchable, correct_query, rank, vocabulary_of, words
from app.smart_query import SmartQuery, StoreRef, parse_query, without

router = APIRouter(prefix="/api", tags=["Search"])

DbSession = Annotated[Session, Depends(get_db)]
SearchText = Annotated[str, Query(max_length=100, description="What the customer typed")]

MAX_PRODUCTS = 6
MAX_BRANDS = 3
MAX_CATEGORIES = 2
MAX_COLOURS = 5
MAX_RESULTS = 60  # far more than the catalogue holds today
MAX_RECOMMENDED = 4


def _on_sale_products(db: Session) -> list[Product]:
    products = db.scalars(
        select(Product)
        .join(Product.category)
        .where(Product.is_active, Category.is_active)
        .options(selectinload(Product.all_variants), selectinload(Product.category))
        .order_by(Product.id)
    ).all()
    return [product for product in products if product.variants]


def _area_of(store_name: str) -> str | None:
    """The area part of a store name: "Sangeetha - MG Road" -> "MG Road"."""
    _before, dash, area = store_name.rpartition(" - ")
    return (area.strip() or None) if dash else None


def _accessory_only_words(products) -> set[str]:
    """Words (and compact brands) used by accessories but by no phone, e.g. "airpods", "spigen"."""
    phone, accessory = set(), set()
    for product in products:
        bag = phone if product.category.slug == "smartphones" else accessory
        bag.update(words(f"{product.brand} {product.name}"))
        bag.add(compact(product.brand))
    return accessory - phone


@dataclass
class Catalogue:
    """The on-sale catalogue, ready to be searched."""

    products: list[Searchable]
    brands: list[Searchable]
    categories: list[Searchable]
    brand_counts: Counter
    brand_accessory_counts: Counter  # accessories per brand (the rest are phones)
    category_counts: Counter
    category_names: dict[str, str]
    colours: list[str]  # every colour on sale
    product_words: set[str]  # every word of every product and brand name
    accessory_words: set[str]  # words found only in accessory names and brands
    stores: list[StoreRef]  # active stores
    store_cities: dict[int, str]  # store id -> city

    @classmethod
    def load(cls, db: Session) -> "Catalogue":
        products = _on_sale_products(db)
        category_names = {product.category.slug: product.category.name for product in products}
        brand_counts = Counter(product.brand for product in products)
        stores = db.scalars(select(Store).where(Store.is_active).order_by(Store.id)).all()
        return cls(
            products=[
                Searchable(key=product, names=[product.name, f"{product.brand} {product.name}"])
                for product in products
            ],
            brands=[Searchable(key=brand, names=[brand]) for brand in brand_counts],
            categories=[
                Searchable(
                    key=slug,
                    names=[name],
                    words=words(f"{name} {slug} phones mobiles" if slug == "smartphones" else f"{name} {slug} accessories"),
                )
                for slug, name in category_names.items()
            ],
            brand_counts=brand_counts,
            brand_accessory_counts=Counter(
                product.brand for product in products if product.category.slug != "smartphones"
            ),
            category_counts=Counter(product.category.slug for product in products),
            category_names=category_names,
            colours=sorted(
                {variant.color_name for product in products for variant in product.variants if variant.color_name}
            ),
            product_words={
                word for product in products for word in words(f"{product.brand} {product.name}")
            },
            accessory_words=_accessory_only_words(products),
            stores=[StoreRef(id=store.id, city=store.city, area=_area_of(store.name)) for store in stores],
            store_cities={store.id: store.city for store in stores},
        )

    def understand(self, query: str) -> SmartQuery:
        return parse_query(
            query,
            brands=list(self.brand_counts),
            colours=self.colours,
            product_words=self.product_words,
            stores=self.stores,
            accessory_words=self.accessory_words,
        )

    def match(self, text: str, limits: tuple[int, int, int]):
        products, brands, categories = limits
        return (
            rank(text, self.products, products),
            rank(text, self.brands, brands),
            rank(text, self.categories, categories),
        )

    def search(self, query: str, limits: tuple[int, int, int], *, correct: bool = True):
        """
        Matches for the query. If nothing matches as typed, tries again with
        spelling corrections ("samsng" -> "Samsung"). Returns the matches and
        the corrected query (None if no correction was used).
        """
        found = self.match(query, limits)
        if any(found) or not correct:
            return found, None
        vocabulary = vocabulary_of(
            [name for item in self.products + self.brands + self.categories for name in item.names]
            + ["phones mobiles"]
        )
        corrected = correct_query(query, vocabulary)
        if corrected:
            fixed = self.match(corrected, limits)
            if any(fixed):
                return fixed, corrected
        return found, None


@dataclass
class SmartMatches:
    """Products for a smart search, each with the variants that match."""

    matches: list[tuple[Product, list[ProductVariant]]]
    corrected: str | None
    price_hint: float | None


def smart_search(db: Session, catalogue: Catalogue, smart: SmartQuery, *, correct: bool = True) -> SmartMatches:
    """
    Products whose name matches the words left over (or every product when
    there are none), keeping only the variants that match the price,
    storage, colour and stock asked for.
    """
    corrected = None
    if smart.text:
        (found, _brands, _categories), corrected = catalogue.search(smart.text, (MAX_RESULTS, 0, 0), correct=correct)
        candidates = [item.key for item in found]
    elif smart.is_empty:
        candidates = []
    else:
        candidates = [item.key for item in catalogue.products]

    if smart.brands:
        candidates = [product for product in candidates if product.brand in smart.brands]
    attach_availability(db, candidates)

    matches = []
    for product in candidates:
        variants = [variant for variant in product.variants if smart.accepts(variant)]
        if variants:
            matches.append((product, variants))

    def from_price(match: tuple[Product, list[ProductVariant]]) -> float:
        return min(float(variant.price) for variant in match[1])

    if smart.sort == "price-asc":
        matches.sort(key=from_price)
    elif smart.sort == "price-desc":
        matches.sort(key=from_price, reverse=True)

    # Nothing under the price asked for? Say what the cheapest match costs.
    price_hint = None
    if not matches and smart.max_price is not None:
        prices = [
            float(variant.price)
            for product in candidates
            for variant in product.variants
            if smart.accepts(variant, ignore_price=True)
        ]
        price_hint = min(prices, default=None)

    return SmartMatches(matches=matches[:MAX_RESULTS], corrected=corrected, price_hint=price_hint)


Match = tuple[Product, list[ProductVariant]]


@dataclass
class Recommendations:
    """What to offer when a search found nothing. All from real stock."""

    relaxations: list[RelaxationOut]
    reason: str
    matches: list[Match]


def _cheapest(match: Match) -> float:
    return min(float(variant.price) for variant in match[1])


def recommend(db: Session, catalogue: Catalogue, query: str, smart: SmartQuery, result: SmartMatches) -> Recommendations:
    """
    For a search with no results: each understood part that, dropped, would
    find phones (with how many), and a few of the closest phones with a
    plain reason for showing them.
    """
    relaxed: list[tuple[str, str, list[Match], str]] = []
    for item in smart.understood:
        if item.kind == "sort":
            continue  # changes the order, never what's found
        relaxed_query = without(query, item)
        if not words(relaxed_query):
            continue  # dropping the only part would just list everything
        found = smart_search(db, catalogue, catalogue.understand(relaxed_query)).matches
        if found:
            relaxed.append((item.label, relaxed_query, found, item.kind))

    relaxations = [RelaxationOut(label=label, query=q, count=len(found)) for label, q, found, _kind in relaxed]
    by_price = next((found for _label, _q, found, kind in relaxed if kind == "price"), None)
    if result.price_hint is not None and by_price:
        return Recommendations(relaxations, "Closest to your budget", sorted(by_price, key=_cheapest)[:MAX_RECOMMENDED])
    if relaxed:
        label, _q, found, _kind = max(relaxed, key=lambda entry: len(entry[2]))
        return Recommendations(relaxations, f"Everything except “{label}”", found[:MAX_RECOMMENDED])

    # Nothing close: phones that can be bought today, cheapest first.
    products = attach_availability(db, [item.key for item in catalogue.products])
    in_stock = [(product, [v for v in product.variants if v.available > 0]) for product in products]
    in_stock = sorted([match for match in in_stock if match[1]], key=_cheapest)
    return Recommendations(relaxations, "In stock at a store now", in_stock[:MAX_RECOMMENDED])


def _matched_out(product: Product, variants: list[ProductVariant]) -> ProductOut:
    """A product with only the given variants, so "From" prices respect the search."""
    out = ProductOut.model_validate(product)
    keep = {variant.id for variant in variants}
    out.variants = [variant for variant in out.variants if variant.id in keep]
    return out


def _understood_out(query: str, smart: SmartQuery) -> list[UnderstoodOut]:
    return [
        UnderstoodOut(kind=item.kind, label=item.label, without=without(query, item))
        for item in smart.understood
    ]


def _product_suggestion(
    product: Product, store_cities: dict[int, str], variants: list[ProductVariant] | None = None
) -> ProductSuggestion:
    """
    A suggestion built from the given variants (all on sale by default).
    Needs attach_availability to have run, for the store cities.
    """
    variants = variants or product.variants
    cities: list[str] = []
    for store_id in sorted({store_id for variant in variants for store_id in variant.in_stock_at}):
        city = store_cities.get(store_id)
        if city and city not in cities:
            cities.append(city)
    # Price and colours lead with what can actually be bought.
    in_stock = [variant for variant in variants if variant.available > 0]
    cheapest = min(in_stock or variants, key=lambda variant: (variant.price, variant.id))
    colours: list[str] = []
    for variant in in_stock + variants:
        if variant.color_hex and variant.color_hex not in colours:
            colours.append(variant.color_hex)
    storage = sorted({variant.storage_gb for variant in variants if variant.storage_gb is not None})
    return ProductSuggestion(
        slug=product.slug,
        brand=product.brand,
        name=product.name,
        category_slug=product.category.slug,
        from_price=float(cheapest.price),
        from_mrp=float(cheapest.mrp),
        colours=colours[:MAX_COLOURS],
        colour_count=len(colours),
        storage_options=storage,
        store_cities=cities,
    )


@router.get("/search/suggestions", response_model=SearchSuggestionsOut)
def search_suggestions(db: DbSession, response: Response, q: SearchText = "") -> SearchSuggestionsOut:
    """
    Products, brands and categories matching the text typed so far. With an
    empty query, returns every brand and category to browse.
    """
    # Not cached: suggestions include live stock, which changes at any time.
    response.headers["Cache-Control"] = "no-store"
    catalogue = Catalogue.load(db)

    def brands_out(items: list[Searchable]) -> list[BrandSuggestion]:
        return [
            BrandSuggestion(
                name=b.key,
                product_count=catalogue.brand_counts[b.key] - catalogue.brand_accessory_counts[b.key],
                accessory_count=catalogue.brand_accessory_counts[b.key],
            )
            for b in items
        ]

    def categories_out(items: list[Searchable]) -> list[CategorySuggestion]:
        return [
            CategorySuggestion(
                slug=c.key,
                name=catalogue.category_names[c.key],
                product_count=catalogue.category_counts[c.key],
            )
            for c in items
        ]

    typed = q.strip()
    # A search in Hindi or Telugu script has no Latin words until it is read.
    if not words(typed) and not words(normalize_query(typed).text):
        return SearchSuggestionsOut(
            query=typed,
            products=[],
            brands=brands_out(catalogue.brands),
            categories=categories_out(catalogue.categories),
            effective_price_rules=pricing_samples.rules(),
        )

    # An exact SKU (typed or scanned from a barcode): that phone, in that option.
    sku_hit = search_sql.find_sku(db, typed)
    if sku_hit:
        product = next((item.key for item in catalogue.products if item.key.id == sku_hit[0]), None)
        if product:
            attach_availability(db, [product])  # live stock, for the store cities
            variant = [v for v in product.variants if v.id == sku_hit[1]]
            return SearchSuggestionsOut(
                query=typed, brands=[], categories=[],
                note=f"Exact SKU match: {sku_hit[2]}",
                products=[_product_suggestion(product, catalogue.store_cities, variant or None)],
            )

    # Search v2: normalise first (Hinglish, spoken numbers, short forms),
    # and handle upgrade and multi-phone searches.
    reading = engine.read_query(catalogue, typed, smart_mode=True)
    extras = engine.extras(reading, mode="smart")
    if reading.upgrade_model:
        upgrade_from, matches, _tags, upgrade_note = engine.upgrade_results(db, catalogue, reading.upgrade_model)
        return SearchSuggestionsOut(
            **extras, query=typed, note=upgrade_note, upgrade_from=upgrade_from, brands=[], categories=[],
            products=[_product_suggestion(p, catalogue.store_cities, v) for p, v in matches[:MAX_PRODUCTS]],
        )
    if reading.combo:
        combos, budget, combo_note = engine.combos_for(db, catalogue, reading)
        return SearchSuggestionsOut(
            **extras, query=typed, note=combo_note, products=[], brands=[], categories=[],
            understood=_understood_out(reading.query, reading.smart) if reading.smart else [],
            combos=combos[:3], combo_size=reading.combo.size, combo_budget=budget,
        )
    out = _suggestions_for(db, catalogue, reading.query, brands_out, categories_out)
    return out.model_copy(update={**extras, "query": typed})


def _suggestions_for(db: Session, catalogue: "Catalogue", query: str, brands_out, categories_out) -> SearchSuggestionsOut:
    """The suggestions for a (normalised) query: products, brands, categories."""

    def with_recommendations(out: SearchSuggestionsOut, smart: SmartQuery, result: SmartMatches):
        if not result.matches:
            rec = recommend(db, catalogue, query, smart, result)
            out.relaxations = rec.relaxations
            out.recommended_reason = rec.reason
            out.recommended = [_product_suggestion(p, catalogue.store_cities, v) for p, v in rec.matches]
        return out

    smart = catalogue.understand(query)
    if smart.is_smart:
        result = smart_search(db, catalogue, smart)
        return with_recommendations(
            SearchSuggestionsOut(
                query=query,
                corrected_query=result.corrected,
                understood=_understood_out(query, smart),
                note=smart.note,
                products=[_product_suggestion(p, catalogue.store_cities, v) for p, v in result.matches[:MAX_PRODUCTS]],
                brands=[],
                categories=[],
            ),
            smart,
            result,
        )

    (products, brands, categories), corrected = catalogue.search(
        query, (MAX_PRODUCTS, MAX_BRANDS, MAX_CATEGORIES)
    )
    if not (products or brands or categories):
        # "show me samsung phones": no name matches the whole thing, but
        # without the everyday words it does.
        result = smart_search(db, catalogue, smart)
        return with_recommendations(
            SearchSuggestionsOut(
                query=query,
                corrected_query=result.corrected,
                understood=_understood_out(query, smart),
                products=[_product_suggestion(p, catalogue.store_cities, v) for p, v in result.matches[:MAX_PRODUCTS]],
                brands=[],
                categories=[],
            ),
            smart,
            result,
        )
    return SearchSuggestionsOut(
        query=query,
        corrected_query=corrected,
        products=[
            _product_suggestion(product, catalogue.store_cities)
            for product in attach_availability(db, [item.key for item in products])
        ],
        brands=brands_out(brands),
        categories=categories_out(categories),
    )


@router.get("/search", response_model=SearchResultsOut)
def search_results(
    db: DbSession,
    q: SearchText = "",
    mode: Annotated[str, Query(pattern="^(smart|strict)$")] = "smart",
    brand: Annotated[str | None, Query(max_length=300)] = None,
    storage: Annotated[str | None, Query(max_length=100)] = None,
    colour: Annotated[str | None, Query(max_length=300)] = None,
    price: Annotated[str | None, Query(max_length=20)] = None,
    stock: Annotated[str | None, Query(max_length=10)] = None,
    store: Annotated[str | None, Query(max_length=100)] = None,
    xray: bool = False,
    log: bool = False,
    source: Annotated[str, Query(pattern="^(results_page|spotlight)$")] = "results_page",
) -> SearchResultsOut:
    """
    Every product matching the query, best match first, with each variant's
    stock across active stores (for the "In stock" filter). Searching for a
    category ("phones") returns the products in it.

    Search v2 adds (all optional fields): facet counts against the page's
    filters, constraint-breaker escapes with exact counts, near matches
    with "why" tags (Smart mode), upgrade and multi-phone modes, sample
    EMI / exchange prices, instant answers, anonymous logging (log=true)
    and, only when SEARCH_DEV_TOOLS is on, an X-ray ranking breakdown.
    """
    timer = engine.Timer()
    settings = get_settings()
    use_xray = xray and settings.search_dev_tools
    smart_mode = mode != "strict"
    raw = q.strip()
    if not words(raw) and not words(normalize_query(raw, smart=smart_mode).text):
        return SearchResultsOut(query=raw, products=[], search_mode=mode,
                                effective_price_rules=pricing_samples.rules())

    catalogue = Catalogue.load(db)
    all_products = [item.key for item in catalogue.products]
    attach_availability(db, all_products)
    page = engine.PageFilters.parse(brand, storage, colour, price, stock, store)
    reading = engine.read_query(catalogue, raw, smart_mode=smart_mode)
    query = reading.query
    smart = reading.smart
    sku_hit = search_sql.find_sku(db, raw)

    tags: dict[str, list[str]] = {}
    notes: list[str] = []
    corrected = None
    price_hint = None
    understood: list[UnderstoodOut] = []
    upgrade_from = None
    combos: list = []
    combo_budget = None
    text_ids: list[int] | None = None
    matches: list[Match] = []

    if reading.upgrade_model:
        upgrade_from, matches, tags, upgrade_note = engine.upgrade_results(db, catalogue, reading.upgrade_model)
        notes.append(upgrade_note)
        text_query, keep_order = "", True
        text_ids = [product.id for product, _v in matches]
    elif sku_hit:
        product = next((p for p in all_products if p.id == sku_hit[0]), None)
        matches = [(product, list(product.variants))] if product else []
        text_query, keep_order = raw, True
        text_ids = [product.id] if product else []
    else:
        assert smart is not None
        if not smart.is_smart and not reading.combo:
            (found_items, _brands, categories), corrected = catalogue.search(
                query, (MAX_RESULTS, 0, MAX_CATEGORIES), correct=smart_mode
            )
            found = [item.key for item in found_items]
            if not found and categories:
                slugs = {item.key for item in categories}
                found = [p for p in all_products if p.category.slug in slugs]
            matches = [(product, list(product.variants)) for product in found[:MAX_RESULTS]]
            text_ids = [product.id for product in found]
        if not matches:
            result = smart_search(db, catalogue, smart, correct=smart_mode)
            matches = result.matches
            corrected = result.corrected or corrected
            price_hint = result.price_hint
            understood = _understood_out(query, smart)
            if smart.note:
                notes.append(smart.note)
            if smart.text:
                (found_items, _b, _c), _corr = catalogue.search(smart.text, (MAX_RESULTS, 0, 0), correct=smart_mode)
                text_ids = [item.key.id for item in found_items]
            elif smart.is_empty:
                text_ids = []
            else:
                text_ids = None  # every product
        text_query = (smart.text if smart.is_smart else query) if not corrected else corrected
        keep_order = bool(smart.sort)

    matches, scores = engine.rank_matches(
        db, matches, text_query, synonym_hit=reading.normalized.changed, smart_mode=smart_mode, keep_order=keep_order
    )
    # Typos and partial codes the word matcher missed: only when it found nothing.
    if smart_mode and smart and not sku_hit and text_query and not smart.is_empty and not reading.combo and not matches:
        extra = engine.fuzzy_extra(
            catalogue, scores, {p.id for p, _v in matches}, smart if smart.is_smart else None, text=text_query
        )
        if extra:
            matches += extra
            if text_ids is not None:
                text_ids = list(dict.fromkeys(text_ids + [p.id for p, _v in extra]))

    if reading.combo:
        combos, combo_budget, combo_note = engine.combos_for(db, catalogue, reading)
        if combo_note:
            notes.append(combo_note)
        chosen: dict[int, set[int]] = {}
        for combo in combos:
            for item in combo.items:
                product = next(p for p in all_products if p.slug == item.slug)
                chosen.setdefault(product.id, set()).add(next(v.id for v in product.variants if v.sku == item.sku))
        matches = [(p, [v for v in p.variants if v.id in chosen[p.id]]) for p in all_products if p.id in chosen]
        understood = _understood_out(query, smart) if smart else []

    filters = engine.build_filters(smart if not reading.upgrade_model else None, page)
    if reading.combo:
        filters = filters.without("price")
    if sku_hit:
        filters = engine.build_filters(None, page)
    if filters.active() and text_ids != []:
        filtered_count = len(search_sql.matching_product_ids(db, text_ids, filters))
    else:
        filtered_count = len(matches)
    facets = engine.facets_out(db, text_ids, filters) if text_ids != [] else None

    out = SearchResultsOut(
        **engine.extras(reading, mode=mode),
        query=raw,
        corrected_query=corrected,
        understood=understood,
        note=" ".join(notes) or None,
        price_hint=price_hint,
        products=[engine.product_out(product, variants) for product, variants in matches],
        facets=facets,
        filtered_count=filtered_count,
        upgrade_from=upgrade_from,
        combos=combos,
        combo_size=reading.combo.size if reading.combo else None,
        combo_budget=combo_budget,
    )
    if corrected and not out.original_query:
        out.original_query = raw

    # Nothing found: escapes with exact counts, and the closest phones.
    if filtered_count == 0 and not reading.special:
        if filters.active() and text_ids != []:
            out.relaxations = engine.relaxations_for(db, text_ids, filters, reading, page)
        if not matches and smart:
            rec = recommend(db, catalogue, query, smart, SmartMatches(matches=[], corrected=corrected, price_hint=price_hint))
            if not out.relaxations:
                out.relaxations = rec.relaxations
            out.recommended_reason = rec.reason
            out.recommended = [_matched_out(product, variants) for product, variants in rec.matches]

    # Smart mode: near matches (one rule missed), each with why it's shown.
    relaxed_slugs: set[str] = set()
    if smart_mode and smart and smart.is_smart and len(matches) < 3 and not reading.special and not sku_hit:
        pool = [p for p in all_products if text_ids is None or p.id in set(text_ids)]
        if smart.brands:
            pool = [p for p in pool if p.brand in smart.brands]
        for product, variants, why in engine.near_matches(pool, smart, {p.id for p, _v in matches}):
            out.relaxed_matches.append(RelaxedMatchOut(product=engine.product_out(product, variants), tags=why))
            relaxed_slugs.add(product.slug)

    out.match_info = engine.match_info(
        tags, scores, [p for p, _v in matches], xray=use_xray,
        sku=sku_hit[2] if sku_hit else None, sku_product=sku_hit[0] if sku_hit else None,
    )
    if log:
        out.search_event_id = search_sql.log_search(
            db, query=raw, normalized_query=query, corrected_query=corrected,
            result_count=filtered_count, search_mode=mode, source=source,
        )
    if use_xray:
        out.query_time_ms = timer.ms()
    return out


@router.get("/search/popular", response_model=list[PopularSearchOut])
def popular(db: DbSession, response: Response) -> list[PopularSearchOut]:
    """Real popular searches from the anonymous logs. Empty when there aren't enough yet."""
    response.headers["Cache-Control"] = "no-store"
    return [PopularSearchOut(**row) for row in search_sql.popular_searches(db)]


@router.post("/search/click", status_code=204)
def search_click(db: DbSession, click: SearchClickIn) -> Response:
    """Logs which result was opened, anonymously. Always answers 204."""
    search_sql.log_click(
        db, query=click.query, normalized_query=click.normalized_query, slug=click.slug,
        sku=click.sku, position=click.position, search_event_id=click.search_event_id,
    )
    return Response(status_code=204)


@router.get("/search/insights")
def search_insights(db: DbSession, days: Annotated[int, Query(ge=1, le=365)] = 30) -> dict:
    """Dev-only summaries of the anonymous logs. Not found unless SEARCH_DEV_TOOLS is on."""
    if not get_settings().search_dev_tools:
        raise HTTPException(status_code=404, detail="Not Found")
    return search_sql.insights(db, days=days)
