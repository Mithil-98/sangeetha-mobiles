"""
Pydantic schemas: the exact shape of the JSON the API sends back.

They are separate from the database models on purpose, so we choose what
is public (for example, stock shows only the available quantity, not the
internal on-hand and reserved counts). Field names are converted to
camelCase (storage_gb -> storageGb) to match JavaScript conventions.
"""

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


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
