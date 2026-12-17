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

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Category, Product, ProductVariant, Store
from app.routers.catalogue import attach_availability
from app.schemas import (
    BrandSuggestion,
    CategorySuggestion,
    ProductOut,
    ProductSuggestion,
    RelaxationOut,
    SearchResultsOut,
    SearchSuggestionsOut,
    UnderstoodOut,
)
from app.search import Searchable, correct_query, rank, vocabulary_of, words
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


@dataclass
class Catalogue:
    """The on-sale catalogue, ready to be searched."""

    products: list[Searchable]
    brands: list[Searchable]
    categories: list[Searchable]
    brand_counts: Counter
    category_counts: Counter
    category_names: dict[str, str]
    colours: list[str]  # every colour on sale
    product_words: set[str]  # every word of every product and brand name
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
                Searchable(key=slug, names=[name], words=words(f"{name} {slug} phones mobiles"))
                for slug, name in category_names.items()
            ],
            brand_counts=brand_counts,
            category_counts=Counter(product.category.slug for product in products),
            category_names=category_names,
            colours=sorted(
                {variant.color_name for product in products for variant in product.variants if variant.color_name}
            ),
            product_words={
                word for product in products for word in words(f"{product.brand} {product.name}")
            },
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
        )

    def match(self, text: str, limits: tuple[int, int, int]):
        products, brands, categories = limits
        return (
            rank(text, self.products, products),
            rank(text, self.brands, brands),
            rank(text, self.categories, categories),
        )

    def search(self, query: str, limits: tuple[int, int, int]):
        """
        Matches for the query. If nothing matches as typed, tries again with
        spelling corrections ("samsng" -> "Samsung"). Returns the matches and
        the corrected query (None if no correction was used).
        """
        found = self.match(query, limits)
        if any(found):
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


def smart_search(db: Session, catalogue: Catalogue, smart: SmartQuery) -> SmartMatches:
    """
    Products whose name matches the words left over (or every product when
    there are none), keeping only the variants that match the price,
    storage, colour and stock asked for.
    """
    corrected = None
    if smart.text:
        (found, _brands, _categories), corrected = catalogue.search(smart.text, (MAX_RESULTS, 0, 0))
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
        return [BrandSuggestion(name=b.key, product_count=catalogue.brand_counts[b.key]) for b in items]

    def categories_out(items: list[Searchable]) -> list[CategorySuggestion]:
        return [
            CategorySuggestion(
                slug=c.key,
                name=catalogue.category_names[c.key],
                product_count=catalogue.category_counts[c.key],
            )
            for c in items
        ]

    query = q.strip()
    if not words(query):
        return SearchSuggestionsOut(
            query=query,
            products=[],
            brands=brands_out(catalogue.brands),
            categories=categories_out(catalogue.categories),
        )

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
def search_results(db: DbSession, q: SearchText = "") -> SearchResultsOut:
    """
    Every product matching the query, best match first, with each variant's
    stock across active stores (for the "In stock" filter). Searching for a
    category ("phones") returns the products in it.
    """
    query = q.strip()
    if not words(query):
        return SearchResultsOut(query=query, products=[])

    catalogue = Catalogue.load(db)
    smart = catalogue.understand(query)
    if not smart.is_smart:
        (products, _brands, categories), corrected = catalogue.search(
            query, (MAX_RESULTS, 0, MAX_CATEGORIES)
        )
        found = [item.key for item in products]
        if not found and categories:
            slugs = {item.key for item in categories}
            found = [item.key for item in catalogue.products if item.key.category.slug in slugs]
        if found:
            return SearchResultsOut(
                query=query,
                corrected_query=corrected,
                products=attach_availability(db, found[:MAX_RESULTS]),
            )

    result = smart_search(db, catalogue, smart)
    out = SearchResultsOut(
        query=query,
        corrected_query=result.corrected,
        understood=_understood_out(query, smart),
        note=smart.note,
        price_hint=result.price_hint,
        products=[_matched_out(product, variants) for product, variants in result.matches],
    )
    if not result.matches:
        rec = recommend(db, catalogue, query, smart, result)
        out.relaxations = rec.relaxations
        out.recommended_reason = rec.reason
        out.recommended = [_matched_out(product, variants) for product, variants in rec.matches]
    return out
