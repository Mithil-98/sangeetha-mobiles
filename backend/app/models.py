"""
SQLAlchemy models: Python classes that map to the existing PostgreSQL tables
(created by the SQL files in database/migrations).
Only the columns the API currently needs are mapped.
"""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Column, DateTime, ForeignKey, LargeBinary, Numeric, Table, func
from sqlalchemy.dialects.postgresql import JSONB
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

    parent: Mapped["Category | None"] = relationship(remote_side=[id], lazy="selectin")


# Which phones an accessory is made for (migration 006). Read-only here.
product_compatibility = Table(
    "product_compatibility",
    Base.metadata,
    Column("accessory_product_id", ForeignKey("products.id"), primary_key=True),
    Column("phone_product_id", ForeignKey("products.id"), primary_key=True),
)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    brand: Mapped[str]
    name: Mapped[str]
    slug: Mapped[str]
    short_description: Mapped[str | None]
    is_active: Mapped[bool]
    # Migration 006: real specs (JSON), where they came from, sample flags
    specs: Mapped[dict | None] = mapped_column(JSONB)
    spec_sources: Mapped[list | None] = mapped_column(JSONB)
    is_new_arrival: Mapped[bool] = mapped_column(server_default="false")
    launched_in_india_on: Mapped[date | None]

    category: Mapped[Category] = relationship()
    all_variants: Mapped[list["ProductVariant"]] = relationship(
        order_by="(ProductVariant.storage_gb, ProductVariant.ram_gb, ProductVariant.option_label, ProductVariant.id)"
    )
    # Phones this accessory is made for, and accessories made for this phone
    compatible_phones: Mapped[list["Product"]] = relationship(
        secondary=product_compatibility,
        primaryjoin="Product.id == product_compatibility.c.accessory_product_id",
        secondaryjoin="Product.id == product_compatibility.c.phone_product_id",
        order_by="Product.id",
        viewonly=True,
        lazy="selectin",  # loaded in one extra query for a whole list
    )
    compatible_accessories: Mapped[list["Product"]] = relationship(
        secondary=product_compatibility,
        primaryjoin="Product.id == product_compatibility.c.phone_product_id",
        secondaryjoin="Product.id == product_compatibility.c.accessory_product_id",
        order_by="Product.id",
        viewonly=True,
    )

    @property
    def category_slug(self) -> str:
        return self.category.slug

    @property
    def parent_category_slug(self) -> str | None:
        return self.category.parent.slug if self.category.parent else None

    @property
    def compatible_with(self) -> list["Product"]:
        return [p for p in self.compatible_phones if p.is_active]

    @property
    def accessories(self) -> list["Product"]:
        return [p for p in self.compatible_accessories if p.is_active]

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
    ram_gb: Mapped[int | None]
    option_label: Mapped[str | None]
    color_name: Mapped[str | None]
    color_hex: Mapped[str | None]
    mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency_code: Mapped[str]
    is_active: Mapped[bool]

    # Read-only link back to the product (Product.all_variants loads the other way).
    product: Mapped[Product] = relationship(viewonly=True)

    # Units available across all active stores. Not a database column: the
    # endpoints that send it fill it in from the inventory table.
    available = 0
    # Ids of the active stores holding at least one unit. Also filled in by
    # the endpoints (a tuple, so the shared default can't be changed by accident).
    in_stock_at: tuple[int, ...] = ()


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
    # The account that placed it, or None for guest checkout (migration 003).
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("customers.id"))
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
    variant: Mapped[ProductVariant] = relationship(viewonly=True)

    # Current catalogue details, so order lists can show the right picture.
    @property
    def product_slug(self) -> str:
        return self.variant.product.slug

    @property
    def color_hex(self) -> str | None:
        return self.variant.color_hex


class Customer(Base):
    """An account (database/migrations/003_create_accounts_schema.sql)."""

    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str]
    email: Mapped[str]
    password_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class CustomerSession(Base):
    """One signed-in browser. Holds the SHA-256 of its cookie token."""

    __tablename__ = "customer_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"))
    token_hash: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
