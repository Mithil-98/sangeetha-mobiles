"""
Search endpoints: live suggestions while typing, and the full results page.

Reads only active products, variants and categories. Every price, colour,
storage size and stock figure comes straight from the database.
"""

from collections import Counter
from dataclasses import dataclass
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Category, Product
from app.routers.catalogue import attach_availability
from app.schemas import (
    BrandSuggestion,
    CategorySuggestion,
    ProductSuggestion,
    SearchResultsOut,
    SearchSuggestionsOut,
)
from app.search import Searchable, correct_query, rank, vocabulary_of, words

router = APIRouter(prefix="/api", tags=["Search"])

DbSession = Annotated[Session, Depends(get_db)]
SearchText = Annotated[str, Query(max_length=100, description="What the customer typed")]

MAX_PRODUCTS = 6
MAX_BRANDS = 3
MAX_CATEGORIES = 2
MAX_COLOURS = 5
MAX_RESULTS = 60  # far more than the catalogue holds today


def _on_sale_products(db: Session) -> list[Product]:
    products = db.scalars(
        select(Product)
        .join(Product.category)
        .where(Product.is_active, Category.is_active)
        .options(selectinload(Product.all_variants), selectinload(Product.category))
        .order_by(Product.id)
    ).all()
    return [product for product in products if product.variants]


@dataclass
class Catalogue:
    """The on-sale catalogue, ready to be searched."""

    products: list[Searchable]
    brands: list[Searchable]
    categories: list[Searchable]
    brand_counts: Counter
    category_counts: Counter
    category_names: dict[str, str]

    @classmethod
    def load(cls, db: Session) -> "Catalogue":
        products = _on_sale_products(db)
        category_names = {product.category.slug: product.category.name for product in products}
        brand_counts = Counter(product.brand for product in products)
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


def _product_suggestion(product: Product) -> ProductSuggestion:
    variants = product.variants
    cheapest = min(variants, key=lambda variant: (variant.price, variant.id))
    colours: list[str] = []
    for variant in variants:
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
    )


@router.get("/search/suggestions", response_model=SearchSuggestionsOut)
def search_suggestions(db: DbSession, response: Response, q: SearchText = "") -> SearchSuggestionsOut:
    """
    Products, brands and categories matching the text typed so far. With an
    empty query, returns every brand and category to browse.
    """
    # Short cache: suggestions change only when the catalogue does.
    response.headers["Cache-Control"] = "public, max-age=60"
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

    (products, brands, categories), corrected = catalogue.search(
        query, (MAX_PRODUCTS, MAX_BRANDS, MAX_CATEGORIES)
    )
    return SearchSuggestionsOut(
        query=query,
        corrected_query=corrected,
        products=[_product_suggestion(item.key) for item in products],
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
    (products, _brands, categories), corrected = catalogue.search(
        query, (MAX_RESULTS, 0, MAX_CATEGORIES)
    )
    found = [item.key for item in products]
    if not found and categories:
        slugs = {item.key for item in categories}
        found = [item.key for item in catalogue.products if item.key.category.slug in slugs]

    return SearchResultsOut(
        query=query,
        corrected_query=corrected,
        products=attach_availability(db, found[:MAX_RESULTS]),
    )
