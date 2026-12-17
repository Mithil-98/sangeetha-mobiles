"""
Search endpoint for the Spotlight search: live suggestions while typing.

Reads only active products, variants and categories. Every price, colour
and storage size in a suggestion comes straight from the database.
"""

from collections import Counter
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Category, Product
from app.schemas import (
    BrandSuggestion,
    CategorySuggestion,
    ProductSuggestion,
    SearchSuggestionsOut,
)
from app.search import Searchable, correct_query, rank, vocabulary_of, words

router = APIRouter(prefix="/api", tags=["Search"])

DbSession = Annotated[Session, Depends(get_db)]

MAX_PRODUCTS = 6
MAX_BRANDS = 3
MAX_CATEGORIES = 2
MAX_COLOURS = 5


def _on_sale_products(db: Session) -> list[Product]:
    products = db.scalars(
        select(Product)
        .join(Product.category)
        .where(Product.is_active, Category.is_active)
        .options(selectinload(Product.all_variants), selectinload(Product.category))
        .order_by(Product.id)
    ).all()
    return [product for product in products if product.variants]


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
def search_suggestions(
    db: DbSession,
    response: Response,
    q: Annotated[str, Query(max_length=100, description="What the customer has typed so far")] = "",
) -> SearchSuggestionsOut:
    """
    Products, brands and categories matching the text typed so far. With an
    empty query, returns every brand and category to browse.
    """
    # Short cache: suggestions change only when the catalogue does.
    response.headers["Cache-Control"] = "public, max-age=60"

    products = _on_sale_products(db)
    brand_counts = Counter(product.brand for product in products)
    category_counts = Counter(product.category.slug for product in products)
    category_names = {product.category.slug: product.category.name for product in products}

    brand_items = [Searchable(key=brand, names=[brand]) for brand in brand_counts]
    category_items = [
        Searchable(key=slug, names=[name], words=words(f"{name} {slug} phones mobiles"))
        for slug, name in category_names.items()
    ]

    query = q.strip()
    if not words(query):
        return SearchSuggestionsOut(
            query=query,
            products=[],
            brands=[BrandSuggestion(name=b.key, product_count=brand_counts[b.key]) for b in brand_items],
            categories=[
                CategorySuggestion(slug=c.key, name=category_names[c.key], product_count=category_counts[c.key])
                for c in category_items
            ],
        )

    product_items = [
        Searchable(key=product, names=[product.name, f"{product.brand} {product.name}"])
        for product in products
    ]

    def matches(text: str) -> SearchSuggestionsOut:
        return SearchSuggestionsOut(
            query=query,
            products=[_product_suggestion(item.key) for item in rank(text, product_items, MAX_PRODUCTS)],
            brands=[
                BrandSuggestion(name=item.key, product_count=brand_counts[item.key])
                for item in rank(text, brand_items, MAX_BRANDS)
            ],
            categories=[
                CategorySuggestion(
                    slug=item.key, name=category_names[item.key], product_count=category_counts[item.key]
                )
                for item in rank(text, category_items, MAX_CATEGORIES)
            ],
        )

    result = matches(query)
    if result.products or result.brands or result.categories:
        return result

    # Nothing matched: maybe a spelling mistake. Try again with the closest
    # catalogue words ("samsng" -> "samsung"), and say so in the reply.
    vocabulary = vocabulary_of(
        [name for item in product_items + brand_items + category_items for name in item.names]
        + ["phones mobiles"]
    )
    corrected = correct_query(query, vocabulary)
    if corrected:
        fixed = matches(corrected)
        if fixed.products or fixed.brands or fixed.categories:
            fixed.corrected_query = corrected
            return fixed
    return result
