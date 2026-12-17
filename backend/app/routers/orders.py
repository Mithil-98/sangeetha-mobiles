"""
Order endpoints: placing an order, as a guest or signed in.

The browser sends only WHICH variants and HOW MANY, plus the price it showed.
Everything that decides what is charged (prices, totals, availability) is
looked up and calculated here, from the database. No payment is taken yet.
"""

import secrets
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import CurrentCustomer
from app.database import get_db
from app.models import Inventory, Order, OrderItem, Product, ProductVariant, Store
from app.schemas import OrderCreate, OrderOut

router = APIRouter(prefix="/api", tags=["Orders"])

DbSession = Annotated[Session, Depends(get_db)]

# Delivery is free for every order in this sample store.
DELIVERY_FEE = Decimal("0.00")

# Order numbers use letters and digits that can't be confused when read
# aloud or typed (no 0/O, 1/I/L).
ORDER_NUMBER_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def _new_order_number(db: Session) -> str:
    """A random, unused order number like SM-7K3Q9PXD (31^8: about 850 billion options)."""
    for _ in range(5):
        number = "SM-" + "".join(secrets.choice(ORDER_NUMBER_ALPHABET) for _ in range(8))
        if not db.scalar(select(func.count()).where(Order.order_number == number)):
            return number
    raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Please try again")


def _conflict(code: str, message: str, **details: object) -> HTTPException:
    """409 Conflict: the request was valid, but the cart no longer matches the store."""
    return HTTPException(
        status.HTTP_409_CONFLICT, detail={"code": code, "message": message, **details}
    )


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(order_in: OrderCreate, db: DbSession, signed_in: CurrentCustomer) -> Order:
    """Place an order for the given variants and delivery address."""
    requested = {item.variant_id: item for item in order_in.items}

    # 1. Load the variants, only if they and their product are still on sale.
    rows = db.execute(
        select(ProductVariant, Product)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(
            ProductVariant.id.in_(requested),
            ProductVariant.is_active,
            Product.is_active,
        )
    ).all()
    found = {variant.id: (variant, product) for variant, product in rows}

    unavailable = sorted(set(requested) - set(found))
    if unavailable:
        raise _conflict(
            "unavailable",
            "Some items in your cart are no longer available.",
            variantIds=unavailable,
        )

    # 2. Check stock: the total available across all active stores.
    stock = dict(
        db.execute(
            select(Inventory.variant_id, func.coalesce(func.sum(Inventory.quantity_available), 0))
            .join(Store, Store.id == Inventory.store_id)
            .where(Inventory.variant_id.in_(requested), Store.is_active)
            .group_by(Inventory.variant_id)
        ).all()
    )
    short = [
        {"variantId": variant_id, "available": int(stock.get(variant_id, 0))}
        for variant_id, item in requested.items()
        if stock.get(variant_id, 0) < item.quantity
    ]
    if short:
        raise _conflict(
            "out_of_stock",
            "There isn't enough stock for some items in your cart.",
            items=short,
        )

    # 3. If a price changed since the customer added the phone, stop and show
    #    them the new price rather than charging something they didn't see.
    changed = [
        {"variantId": variant.id, "price": float(variant.price), "mrp": float(variant.mrp)}
        for variant, _product in found.values()
        if variant.price != requested[variant.id].unit_price
    ]
    if changed:
        raise _conflict(
            "price_changed",
            "Some prices have changed. Please review your cart.",
            items=changed,
        )

    # 4. Build the order with prices from the database.
    customer = order_in.customer
    order = Order(
        order_number=_new_order_number(db),
        # Saved to the account if signed in, so it appears in "My orders".
        customer_id=signed_in.id if signed_in else None,
        customer_name=customer.full_name,
        phone=customer.phone,
        email=customer.email,
        address_line1=customer.address_line1,
        address_line2=customer.address_line2,
        city=customer.city,
        state=customer.state,
        postal_code=customer.postal_code,
        delivery_fee=DELIVERY_FEE,
    )
    for item in order_in.items:  # keep the customer's cart order
        variant, product = found[item.variant_id]
        order.items.append(
            OrderItem(
                variant_id=variant.id,
                sku=variant.sku,
                brand=product.brand,
                product_name=product.name,
                color_name=variant.color_name,
                storage_gb=variant.storage_gb,
                unit_mrp=variant.mrp,
                unit_price=variant.price,
                quantity=item.quantity,
                line_total=variant.price * item.quantity,
            )
        )

    order.mrp_total = sum((line.unit_mrp * line.quantity for line in order.items), Decimal(0))
    order.subtotal = sum((line.line_total for line in order.items), Decimal(0))
    order.discount_total = order.mrp_total - order.subtotal
    order.total = order.subtotal + order.delivery_fee

    db.add(order)
    db.commit()
    db.refresh(order)  # loads created_at, status and currency set by the database
    return order
