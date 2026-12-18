"""Catalogue endpoints: products, stores and store-wise stock (read-only)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Category, Inventory, Product, ProductVariant, Store
from app import store_locator
from app.pin_lookup import resolve_pin
from app.schemas import ProductDetailOut, ProductOut, StoreDetailOut, StoreLocatorOut, StoreStockOut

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
        Query(
            max_length=120,
            pattern=SLUG_PATTERN,
            description="Category slug, e.g. smartphones. A parent (accessories) includes its subcategories.",
        ),
    ] = None,
) -> list[Product]:
    """Active products with their on-sale variants, optionally for one category."""
    query = _active_products_query()
    if category:
        parent_ids = select(Category.id).where(Category.slug == category, Category.is_active)
        query = query.where(or_(Category.slug == category, Category.parent_id.in_(parent_ids)))
    products = db.scalars(query).all()
    # Hide products that have nothing on sale.
    return attach_availability(db, [product for product in products if product.variants])


@router.get("/products/{slug}", response_model=ProductDetailOut)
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


SKU_PATTERN = r"^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$"
STORE_KEY_PATTERN = r"^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$"


def _origin(lat: float | None, lng: float | None) -> store_locator.Origin | None:
    if (lat is None) != (lng is None):
        raise HTTPException(status_code=422, detail="Give both lat and lng, or neither")
    return store_locator.Origin(lat, lng) if lat is not None and lng is not None else None


def _variants(db: Session, sku: str | None, product_id: int | None) -> list[int] | None:
    if sku and product_id:
        raise HTTPException(status_code=422, detail="Give sku or product_id, not both")
    variant_ids = store_locator.variants_for(db, sku, product_id)
    if variant_ids == []:
        raise HTTPException(status_code=404, detail="SKU not found" if sku else "Product not found")
    return variant_ids


PIN_FALLBACK_LIMIT = 5


@router.get("/stores", response_model=list[StoreLocatorOut])
def list_stores(
    db: DbSession,
    response: Response,
    q: Annotated[str | None, Query(max_length=100, description="Store name, area, city or PIN code")] = None,
    city: Annotated[str | None, Query(max_length=100)] = None,
    state: Annotated[str | None, Query(max_length=100)] = None,
    sku: Annotated[str | None, Query(max_length=64, pattern=SKU_PATTERN)] = None,
    product_id: Annotated[int | None, Query(gt=0)] = None,
    in_stock_only: bool = False,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
    radius_km: Annotated[float | None, Query(gt=0, le=5000)] = None,
    sort: Annotated[str | None, Query(pattern="^(distance|name|stock)$")] = None,
) -> list[dict]:
    """
    Active stores. With no parameters, every active store in store order (as before).
    Optional: search (q, city, state), live stock of one SKU or product
    (sku / product_id, in_stock_only), distance from a point (lat, lng,
    radius_km; used for this request only and never stored), and sort.
    """
    if in_stock_only and not (sku or product_id):
        raise HTTPException(status_code=422, detail="in_stock_only needs sku or product_id")
    origin = _origin(lat, lng)
    if radius_km is not None and origin is None:
        raise HTTPException(status_code=422, detail="radius_km needs lat and lng")
    # Live stock and a shopper's position: never cache
    response.headers["Cache-Control"] = "no-store"
    variant_ids = _variants(db, sku, product_id)
    found = store_locator.find_stores(
        db, q=q, city=city, state=state, variant_ids=variant_ids,
        in_stock_only=in_stock_only, origin=origin, radius_km=radius_km,
        sort=sort if sort != "distance" or origin else "name",  # no sort: store order
    )
    # A valid 6-digit PIN with no branch of its own: never "0 stores". Show
    # the nearest stores to the PIN's rough centre instead (worked out here,
    # for this request only), and say so.
    place = resolve_pin(q) if q and not found else None
    if place:
        found = store_locator.find_stores(
            db, city=city, state=state, variant_ids=variant_ids, in_stock_only=in_stock_only,
            origin=store_locator.Origin(place.lat, place.lng), sort="distance",
        )[:PIN_FALLBACK_LIMIT]
        marker = {"pin": place.pin, "region": place.region, "precision": place.precision}
        for store in found:
            store["pin_fallback"] = marker
    return found


@router.get("/stores/{store}", response_model=StoreDetailOut)
def get_store(
    db: DbSession,
    response: Response,
    store: Annotated[str, Path(max_length=40, pattern=STORE_KEY_PATTERN, description="Store id or store code")],
    sku: Annotated[str | None, Query(max_length=64, pattern=SKU_PATTERN)] = None,
    product_id: Annotated[int | None, Query(gt=0)] = None,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
) -> dict:
    """One active store (by id or code, e.g. DEV-HYD-001) with the live stock of every phone it holds."""
    found = store_locator.find_stores(
        db, store_key=store, variant_ids=_variants(db, sku, product_id), origin=_origin(lat, lng)
    )
    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found")
    response.headers["Cache-Control"] = "no-store"
    detail = found[0]
    detail["products"] = store_locator.stock_summary(db, detail["id"])
    return detail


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
