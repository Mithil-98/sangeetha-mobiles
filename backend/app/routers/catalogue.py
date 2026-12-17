"""Catalogue endpoints: products, stores and store-wise stock (read-only)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy import and_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Category, Inventory, Product, ProductVariant, Store
from app.schemas import ProductOut, StoreOut, StoreStockOut

router = APIRouter(prefix="/api", tags=["Catalogue"])

DbSession = Annotated[Session, Depends(get_db)]

# Slugs only ever contain lowercase letters, digits and hyphens. Rejecting
# anything else early keeps odd input away from the database.
SLUG_PATTERN = r"^[a-z0-9]+(-[a-z0-9]+)*$"


def attach_availability(db: Session, products: list[Product]) -> list[Product]:
    """
    Fills in each on-sale variant's `available` (units in stock across all
    active stores) and `in_stock_at` (which of those stores have at least
    one), straight from the inventory table. One query for all.
    """
    variants = [variant for product in products for variant in product.variants]
    if not variants:
        return products
    rows = db.execute(
        select(Inventory.variant_id, Inventory.store_id, Inventory.quantity_available)
        .join(Store, Store.id == Inventory.store_id)
        .where(
            Inventory.variant_id.in_([v.id for v in variants]),
            Store.is_active,
            Inventory.quantity_available > 0,
        )
        .order_by(Inventory.store_id)
    ).all()
    totals: dict[int, int] = {}
    stores: dict[int, list[int]] = {}
    for variant_id, store_id, quantity in rows:
        totals[variant_id] = totals.get(variant_id, 0) + quantity
        stores.setdefault(variant_id, []).append(store_id)
    for variant in variants:
        variant.available = totals.get(variant.id, 0)
        variant.in_stock_at = tuple(stores.get(variant.id, ()))
    return products


def _active_products_query():
    return (
        select(Product)
        .join(Product.category)
        .where(Product.is_active, Category.is_active)
        .options(selectinload(Product.all_variants), selectinload(Product.category))
        .order_by(Product.id)
    )


@router.get("/products", response_model=list[ProductOut])
def list_products(
    db: DbSession,
    category: Annotated[
        str | None,
        Query(max_length=120, pattern=SLUG_PATTERN, description="Category slug, e.g. smartphones"),
    ] = None,
) -> list[Product]:
    """Active products with their on-sale variants, optionally for one category."""
    query = _active_products_query()
    if category:
        query = query.where(Category.slug == category)
    products = db.scalars(query).all()
    # Hide products that have nothing on sale.
    return attach_availability(db, [product for product in products if product.variants])


@router.get("/products/{slug}", response_model=ProductOut)
def get_product(
    db: DbSession,
    slug: Annotated[str, Path(max_length=220, pattern=SLUG_PATTERN)],
) -> Product:
    """One product by its slug, e.g. apple-iphone-16."""
    product = db.scalars(_active_products_query().where(Product.slug == slug)).first()
    if product is None or not product.variants:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    attach_availability(db, [product])
    return product


@router.get("/stores", response_model=list[StoreOut])
def list_stores(db: DbSession) -> list[Store]:
    """All active stores."""
    return list(db.scalars(select(Store).where(Store.is_active).order_by(Store.id)))


@router.get("/variants/{variant_id}/stock", response_model=list[StoreStockOut])
def get_variant_stock(
    db: DbSession,
    variant_id: Annotated[int, Path(gt=0)],
) -> list[dict]:
    """Available quantity of one variant in every active store (0 if none)."""
    variant = db.scalars(
        select(ProductVariant)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(ProductVariant.id == variant_id, ProductVariant.is_active, Product.is_active)
    ).first()
    if variant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found")

    rows = db.execute(
        select(Store, Inventory.quantity_available)
        .outerjoin(
            Inventory,
            and_(Inventory.store_id == Store.id, Inventory.variant_id == variant_id),
        )
        .where(Store.is_active)
        .order_by(Store.id)
    ).all()
    return [
        {"store": store, "quantity_available": quantity or 0}
        for store, quantity in rows
    ]
