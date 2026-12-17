"""
Endpoints for the signed-in customer's own data. Every query is limited to
the signed-in customer, so nobody can see another customer's orders.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.auth import SignedInCustomer
from app.database import get_db
from app.models import Order, OrderItem, ProductVariant
from app.schemas import OrderOut

router = APIRouter(prefix="/api/account", tags=["Accounts"])

DbSession = Annotated[Session, Depends(get_db)]

MAX_ORDERS_LISTED = 50

# Load each order's items, and their variant and product (for pictures),
# in a few queries instead of one per item.
_WITH_ITEMS = selectinload(Order.items).selectinload(OrderItem.variant).selectinload(ProductVariant.product)


@router.get("/orders", response_model=list[OrderOut])
def my_orders(customer: SignedInCustomer, db: DbSession, response: Response) -> list[Order]:
    """The signed-in customer's orders, newest first."""
    response.headers["Cache-Control"] = "no-store"
    return list(
        db.scalars(
            select(Order)
            .where(Order.customer_id == customer.id)
            .options(_WITH_ITEMS)
            .order_by(Order.created_at.desc(), Order.id.desc())
            .limit(MAX_ORDERS_LISTED)
        )
    )


@router.get("/orders/{order_number}", response_model=OrderOut)
def my_order(order_number: str, customer: SignedInCustomer, db: DbSession, response: Response) -> Order:
    """One of the signed-in customer's orders. Someone else's order gives
    404, the same as an order that doesn't exist."""
    response.headers["Cache-Control"] = "no-store"
    order = db.scalar(
        select(Order)
        .where(Order.order_number == order_number, Order.customer_id == customer.id)
        .options(_WITH_ITEMS)
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order
