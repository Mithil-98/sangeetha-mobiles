"""
SQLAlchemy models: Python classes that map to the existing PostgreSQL tables
(created by database/migrations/001_create_catalogue_schema.sql).
Only the columns the API currently needs are mapped.
"""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import ForeignKey, Numeric, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"))
    name: Mapped[str]
    slug: Mapped[str]
    is_active: Mapped[bool]


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    brand: Mapped[str]
    name: Mapped[str]
    slug: Mapped[str]
    short_description: Mapped[str | None]
    is_active: Mapped[bool]

    category: Mapped[Category] = relationship()
    all_variants: Mapped[list["ProductVariant"]] = relationship(
        order_by="(ProductVariant.storage_gb, ProductVariant.id)"
    )

    @property
    def category_slug(self) -> str:
        return self.category.slug

    @property
    def variants(self) -> list["ProductVariant"]:
        """Only variants that are currently on sale."""
        return [variant for variant in self.all_variants if variant.is_active]


class ProductVariant(Base):
    __tablename__ = "product_variants"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    sku: Mapped[str]
    storage_gb: Mapped[int | None]
    color_name: Mapped[str | None]
    color_hex: Mapped[str | None]
    mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency_code: Mapped[str]
    is_active: Mapped[bool]


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_code: Mapped[str]
    name: Mapped[str]
    city: Mapped[str]
    state: Mapped[str]
    is_active: Mapped[bool]


class Inventory(Base):
    __tablename__ = "inventory"

    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"), primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), primary_key=True)
    quantity_available: Mapped[int]


class Order(Base):
    """A placed order (database/migrations/002_create_orders_schema.sql)."""

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_number: Mapped[str]
    status: Mapped[str] = mapped_column(server_default="placed")
    customer_name: Mapped[str]
    phone: Mapped[str]
    email: Mapped[str | None]
    address_line1: Mapped[str]
    address_line2: Mapped[str | None]
    city: Mapped[str]
    state: Mapped[str]
    postal_code: Mapped[str]
    mrp_total: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    discount_total: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency_code: Mapped[str] = mapped_column(server_default="INR")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderItem.id"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"))
    sku: Mapped[str]
    brand: Mapped[str]
    product_name: Mapped[str]
    color_name: Mapped[str | None]
    storage_gb: Mapped[int | None]
    unit_mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    quantity: Mapped[int]
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    order: Mapped[Order] = relationship(back_populates="items")
