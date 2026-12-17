"""
Pydantic schemas: the exact shape of the JSON the API sends back.

They are separate from the database models on purpose, so we choose what
is public (for example, stock shows only the available quantity, not the
internal on-hand and reserved counts). Field names are converted to
camelCase (storage_gb -> storageGb) to match JavaScript conventions.
"""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from pydantic.alias_generators import to_camel

from app.pincodes import states_for_pin


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,  # allows building schemas from SQLAlchemy objects
    )


class VariantOut(ApiModel):
    id: int
    sku: str
    storage_gb: int | None
    color_name: str | None
    color_hex: str | None
    mrp: float  # rupees; sent as a JSON number
    price: float
    currency_code: str
    available: int  # units in stock across all active stores
    in_stock_at: list[int]  # ids of the active stores with at least one unit


class ProductOut(ApiModel):
    id: int
    slug: str
    brand: str
    name: str
    short_description: str | None
    category_slug: str
    variants: list[VariantOut]


class StoreOut(ApiModel):
    id: int
    store_code: str
    name: str
    city: str
    state: str


class StoreStockOut(ApiModel):
    store: StoreOut
    quantity_available: int


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------

# States and union territories of India, for the delivery address.
INDIAN_STATES = frozenset({
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam",
    "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
    "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh",
    "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
    "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
    "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
})

MAX_QUANTITY_PER_ITEM = 5  # same limit as the website and the database


def _text(min_length: int, max_length: int):
    """A string with spaces trimmed from both ends, within a length range."""
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)
    ]


class InputModel(ApiModel):
    # Reject unknown fields, so typos or extra data aren't silently ignored.
    model_config = ConfigDict(extra="forbid")


class CustomerIn(InputModel):
    full_name: _text(2, 100)
    phone: Annotated[str, StringConstraints(pattern=r"^[6-9][0-9]{9}$")]
    email: Annotated[
        str | None,
        StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
    ] = None
    address_line1: _text(3, 200)
    address_line2: _text(0, 200) | None = None
    city: _text(2, 100)
    state: str
    postal_code: Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{5}$")]

    @field_validator("email", "address_line2", mode="before")
    @classmethod
    def blank_means_none(cls, value: object) -> object:
        """An empty optional field arrives as "", which we store as NULL."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("state")
    @classmethod
    def known_state(cls, value: str) -> str:
        if value not in INDIAN_STATES:
            raise ValueError("Choose a state or union territory of India")
        return value

    @model_validator(mode="after")
    def pin_matches_state(self) -> "CustomerIn":
        """A PIN code from another state means the address is wrong."""
        states = states_for_pin(self.postal_code)
        if not states:
            raise ValueError("postalCode: not a PIN code in a state or union territory")
        if self.state not in states:
            raise ValueError(f"postalCode: this PIN code is in {' or '.join(states)}, not {self.state}")
        return self


class OrderItemIn(InputModel):
    variant_id: Annotated[int, Field(gt=0)]
    quantity: Annotated[int, Field(ge=1, le=MAX_QUANTITY_PER_ITEM)]
    # The price the customer saw. Only used to detect a price change: the
    # amount charged always comes from the database, never from the browser.
    unit_price: Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]


class OrderCreate(InputModel):
    customer: CustomerIn
    items: Annotated[list[OrderItemIn], Field(min_length=1, max_length=20)]

    @field_validator("items")
    @classmethod
    def no_duplicate_variants(cls, items: list[OrderItemIn]) -> list[OrderItemIn]:
        ids = [item.variant_id for item in items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each variant may appear only once")
        return items


class OrderItemOut(ApiModel):
    sku: str
    brand: str
    product_name: str
    product_slug: str
    color_hex: str | None
    color_name: str | None
    storage_gb: int | None
    unit_mrp: float
    unit_price: float
    quantity: int
    line_total: float


class OrderOut(ApiModel):
    """What the customer sees after ordering. Phone, email and street address
    are deliberately left out of the response."""

    order_number: str
    status: str
    created_at: datetime
    customer_name: str
    city: str
    state: str
    items: list[OrderItemOut]
    mrp_total: float
    discount_total: float
    subtotal: float
    delivery_fee: float
    total: float
    currency_code: str


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------

# A short list of passwords that are guessed first in attacks. A real site
# would check a much larger list (for example the "Have I Been Pwned" one).
COMMON_PASSWORDS = frozenset({
    "password", "password1", "password123", "12345678", "123456789", "1234567890",
    "qwerty123", "qwertyuiop", "iloveyou", "11111111", "00000000", "abcd1234",
    "sangeetha", "sangeetha123", "letmein123", "welcome123", "admin123",
})

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128  # long enough for passphrases, short enough to hash quickly

Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    ),
]


class RegisterIn(InputModel):
    full_name: _text(2, 100)
    email: Email
    # Not trimmed: spaces are allowed and count as part of the password.
    password: Annotated[str, StringConstraints(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)]

    @model_validator(mode="after")
    def strong_enough(self) -> "RegisterIn":
        password = self.password.lower()
        if not self.password.strip():
            raise ValueError("password: can't be only spaces")
        if password in COMMON_PASSWORDS:
            raise ValueError("password: too common, choose another")
        if password == self.email or password == self.email.split("@")[0]:
            raise ValueError("password: can't be your email address")
        return self


class LoginIn(InputModel):
    email: Email
    password: Annotated[str, StringConstraints(min_length=1, max_length=MAX_PASSWORD_LENGTH)]


class CustomerOut(ApiModel):
    full_name: str
    email: str
    created_at: datetime


class SessionOut(ApiModel):
    """Who is signed in on this browser; customer is null when nobody is."""

    customer: CustomerOut | None


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------


class ProductSuggestion(ApiModel):
    slug: str
    brand: str
    name: str
    category_slug: str
    from_price: float  # lowest price of the variants on sale
    from_mrp: float  # MRP of that same variant
    colours: list[str]  # colour hex codes, at most 5
    colour_count: int
    storage_options: list[int]
    # Cities of the stores with at least one of these variants in stock.
    store_cities: list[str] = []


class BrandSuggestion(ApiModel):
    name: str
    product_count: int


class CategorySuggestion(ApiModel):
    slug: str
    name: str
    product_count: int


class UnderstoodOut(ApiModel):
    """One part of a smart search, e.g. "Under ₹1,30,000", shown as a chip."""

    kind: str  # brand, price, storage, colour, stock, store or sort
    label: str
    # The search without this part, so the customer can undo it.
    without: str


class RelaxationOut(ApiModel):
    """A way to find phones when a search found none: drop one part of it."""

    label: str  # the part to drop, e.g. "Under ₹30,000"
    query: str  # the search without it
    count: int  # how many phones that finds


class SearchResultsOut(ApiModel):
    """The full search results page: every matching product, best first."""

    query: str
    corrected_query: str | None = None
    understood: list[UnderstoodOut] = []
    # Plain words about what search can't do yet ("Camera ranking isn't...").
    note: str | None = None
    # When a price limit left nothing: the lowest price that matches
    # everything else, so the customer knows how far off they are.
    price_hint: float | None = None
    products: list[ProductOut]
    # Only when nothing matched: ways to widen the search, and the closest
    # phones with a plain reason for showing them.
    relaxations: list[RelaxationOut] = []
    recommended_reason: str | None = None
    recommended: list[ProductOut] = []


class SearchSuggestionsOut(ApiModel):
    query: str
    # Set when nothing matched as typed and these are the results for a
    # spelling correction instead, e.g. "samsung" for "samsng".
    corrected_query: str | None = None
    understood: list[UnderstoodOut] = []
    note: str | None = None
    products: list[ProductSuggestion]
    brands: list[BrandSuggestion]
    categories: list[CategorySuggestion]
    # Only when nothing matched (see SearchResultsOut)
    relaxations: list[RelaxationOut] = []
    recommended_reason: str | None = None
    recommended: list[ProductSuggestion] = []
