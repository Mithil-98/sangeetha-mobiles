"""
Builds the catalogue seed SQL files from the JSON data next to this script.

    python database/seeds/catalog/build_catalog_seeds.py

Reads   database/seeds/catalog/batch_*.json
Writes  database/seeds/003_catalog_flagship_specs.sql      (batch A)
        database/seeds/004_catalog_budget_midrange.sql     (batch B)
        database/seeds/005_catalog_accessories.sql         (batch C)

Each JSON product keeps two parts apart on purpose:
  "real" - facts checked against public manufacturer / spec pages
           (specs, colours, RAM/storage options, India launch MRP, sources)
  "dev"  - FICTITIOUS sample data for the portfolio shop
           (selling-price discount, "new arrival" flag, SKU code, stock)

The generated SQL is idempotent: it only uses INSERT ... ON CONFLICT and
UPDATEs keyed on slug / SKU, so running it twice creates no duplicates.
Existing inventory rows are never changed (new rows use ON CONFLICT DO
NOTHING), and existing SKUs are never renamed or deleted.

Standard library only, so it runs anywhere Python 3.10+ is installed.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEEDS = HERE.parent

STORE_CODES = ["DEV-HYD-001", "DEV-BLR-001", "DEV-CHN-001"]
SKU_RE = re.compile(r"^[A-Z0-9]+(-[A-Z0-9]+)*$")
HEX_RE = re.compile(r"^#[0-9A-F]{6}$")
SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
ROW_SEP = ",\n"


# ---------------------------------------------------------------------------
# SQL helpers
# ---------------------------------------------------------------------------

def q(value) -> str:
    """A SQL literal. Strings are single-quoted with quotes doubled."""
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return repr(value)
    return "'" + str(value).replace("'", "''") + "'"


def qjson(value) -> str:
    if value is None:
        return "NULL"
    return q(json.dumps(value, ensure_ascii=False, separators=(", ", ": "))) + "::jsonb"


def money(value: float) -> str:
    return f"{value:.2f}"


# ---------------------------------------------------------------------------
# Dev (sample) data rules
# ---------------------------------------------------------------------------

def sample_price(mrp: int, discount_pct: float) -> int:
    """Sample selling price: MRP minus the discount, ending in 99 (or MRP itself)."""
    if discount_pct <= 0:
        return mrp
    price = math.floor(mrp * (1 - discount_pct / 100) / 100) * 100 - 1
    return max(1, min(price, mrp))


def _bucket(key: str) -> int:
    return int(hashlib.sha256(key.encode()).hexdigest()[:8], 16)


def sample_stock(skus: list[str], product_slug: str) -> dict[tuple[str, str], int]:
    """
    Deterministic, varied sample stock for every (SKU, DEV store):
    about 1 in 5 rows out of stock, 1 in 5 with 1-2 units ("Last N units"),
    the rest healthy (4-14). Every product gets at least one of each kind,
    and every SKU is in stock somewhere unless the product has only one SKU.
    """
    stock: dict[tuple[str, str], int] = {}
    for sku in skus:
        for store in STORE_CODES:
            n = _bucket(f"{sku}|{store}") % 100
            if n < 20:
                qty = 0
            elif n < 40:
                qty = 1 + n % 2
            else:
                qty = 4 + n % 11
            stock[(sku, store)] = qty
    rows = list(stock)
    # Guarantee the mix inside each product, so every product page can show
    # out-of-stock, "Last N units" and healthy stock somewhere.
    order = sorted(rows, key=lambda r: _bucket(product_slug + r[0] + r[1]))
    if not any(v == 0 for v in stock.values()):
        stock[order[0]] = 0
    if not any(v in (1, 2) for v in stock.values()):
        stock[order[1]] = 2
    if not any(v >= 4 for v in stock.values()):
        stock[order[2]] = 9
    for sku in skus:
        if all(stock[(sku, s)] == 0 for s in STORE_CODES):
            stock[(sku, STORE_CODES[_bucket(sku) % 3])] = 3
    return stock


def colour_code(colour: dict) -> str:
    return colour["code"]


def build_sku(product: dict, variant: dict, colour: dict) -> str:
    """
    Legacy products keep their existing SKU style DEV-<model>-<storage>-<colour>
    (e.g. DEV-IP16P-128-BTI). New phones add RAM: DEV-<model>-<ram>-<storage>-<colour>.
    Accessories: DEV-<model>[-<option>]-<colour>.
    """
    code = product["dev"]["code"]
    style = product["dev"].get("skuStyle", "ram")
    storage = variant.get("storageGb")
    storage_part = None if storage is None else ("1TB" if storage == 1024 else str(storage))
    parts = ["DEV", code]
    if style == "legacy":
        parts.append(storage_part)
    elif style == "ram":
        parts += [str(variant["ramGb"]) if variant.get("ramGb") else "NA", storage_part]
    elif style == "accessory":
        if variant.get("optionCode"):
            parts.append(variant["optionCode"])
    parts.append(colour_code(colour))
    sku = "-".join(p for p in parts if p)
    if not SKU_RE.match(sku):
        raise ValueError(f"bad SKU {sku}")
    return sku


def expand_variants(product: dict) -> list[dict]:
    """Every option x colour (a variant may limit itself to some colours)."""
    real = product["real"]
    out = []
    for variant in real["variants"]:
        allowed = variant.get("colours")
        for colour in real["colours"]:
            if allowed and colour["name"] not in allowed:
                continue
            mrp = int(variant["mrp"])
            discount = float(variant.get("devDiscountPct", product["dev"]["discountPct"]))
            out.append({
                "sku": build_sku(product, variant, colour),
                "ramGb": variant.get("ramGb"),
                "storageGb": variant.get("storageGb"),
                "optionLabel": variant.get("optionLabel"),
                "colorName": colour["name"],
                "colorHex": colour["hex"],
                "mrp": mrp,
                "price": sample_price(mrp, discount),
            })
    return out


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

def validate(batch: dict, known_slugs: set[str]) -> None:
    seen_skus: set[str] = set()
    for product in batch["products"]:
        slug = product["slug"]
        assert SLUG_RE.match(slug), slug
        for colour in product["real"]["colours"]:
            assert HEX_RE.match(colour["hex"]), (slug, colour)
        for variant in expand_variants(product):
            assert variant["sku"] not in seen_skus, variant["sku"]
            seen_skus.add(variant["sku"])
            assert 0 < variant["price"] <= variant["mrp"], variant
        for phone in product["real"].get("compatibleWith", []):
            assert phone in known_slugs, (slug, phone)


# ---------------------------------------------------------------------------
# SQL generation
# ---------------------------------------------------------------------------

def header(batch: dict) -> str:
    return f"""-- =============================================================================
-- Seed {batch['seedFile'][:3]}: {batch['title']}
-- DEVELOPMENT ONLY. GENERATED by database/seeds/catalog/build_catalog_seeds.py
-- from database/seeds/catalog/{batch['jsonFile']} - edit the JSON, then rebuild.
--
-- REAL (checked against the public pages listed in products.spec_sources):
--   specs, official colour names, RAM/storage options, India launch MRP.
--   Colour hex codes are faithful approximations: manufacturers do not
--   publish hex values. Any spec that could not be verified is left out.
--
-- SAMPLE / FICTITIOUS (not Sangeetha Mobiles data, not real offers):
--   selling prices (discounts off MRP), "new arrival" flags, DEV- SKU codes
--   and every stock quantity in the DEV- stores.
--
-- Idempotent: safe to run more than once, creates no duplicates. Existing
-- SKUs are never renamed or deleted, and existing inventory rows are never
-- changed (quantity_on_hand / quantity_reserved untouched).
--
-- Requires migration 006. Run as a database owner:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/seeds/{batch['seedFile']}
-- =============================================================================

BEGIN;
"""


def categories_sql(batch: dict) -> str:
    cats = batch.get("categories", [])
    if not cats:
        return ""
    lines = ["\n-- Categories (insert if missing; existing ones are left as they are)"]
    for cat in cats:
        parent = cat.get("parent")
        parent_sql = f"(SELECT id FROM categories WHERE slug = {q(parent)})" if parent else "NULL"
        lines.append(
            "INSERT INTO categories (parent_id, name, slug, description, sort_order)\n"
            f"VALUES ({parent_sql}, {q(cat['name'])}, {q(cat['slug'])}, {q(cat['description'])}, {cat['sortOrder']})\n"
            "ON CONFLICT (slug) DO NOTHING;"
        )
    return "\n".join(lines) + "\n"


def products_sql(batch: dict) -> str:
    rows = []
    for p in batch["products"]:
        real, dev = p["real"], p["dev"]
        rows.append(
            "    (" + ", ".join([
                q(p["category"]), q(p["brand"]), q(p["name"]), q(p["slug"]),
                q(p["shortDescription"]), q(p["description"]),
                qjson(real["specs"]), qjson(real["sources"]),
                q(bool(dev.get("isNewArrival"))),
                (q(real["launchedInIndiaOn"]) + "::date") if real.get("launchedInIndiaOn") else "NULL::date",
            ]) + ")"
        )
    return f"""
-- Products: insert new ones; for existing ones (same slug) fill in the real
-- specs, descriptions and sample flags. Brand, name and category of an
-- existing product are not changed.
INSERT INTO products
    (category_id, brand, name, slug, short_description, description,
     specs, spec_sources, is_new_arrival, launched_in_india_on)
SELECT c.id, v.brand, v.name, v.slug, v.short_description, v.description,
       v.specs, v.spec_sources, v.is_new_arrival, v.launched_in_india_on
FROM (VALUES
{ROW_SEP.join(rows)}
) AS v (category_slug, brand, name, slug, short_description, description,
        specs, spec_sources, is_new_arrival, launched_in_india_on)
JOIN categories AS c ON c.slug = v.category_slug
ON CONFLICT (slug) DO UPDATE
SET short_description    = EXCLUDED.short_description,
    description          = EXCLUDED.description,
    specs                = EXCLUDED.specs,
    spec_sources         = EXCLUDED.spec_sources,
    is_new_arrival       = EXCLUDED.is_new_arrival,
    launched_in_india_on = EXCLUDED.launched_in_india_on;
"""


def variants_sql(batch: dict) -> tuple[str, list[tuple[str, str]]]:
    rows, all_skus = [], []
    for p in batch["products"]:
        for v in expand_variants(p):
            all_skus.append((p["slug"], v["sku"]))
            rows.append(
                "    (" + ", ".join([
                    q(p["slug"]), q(v["sku"]), q(v["ramGb"]), q(v["storageGb"]), q(v["optionLabel"]),
                    q(v["colorName"]), q(v["colorHex"]), money(v["mrp"]), money(v["price"]),
                ]) + ")"
            )
    sql = f"""
-- Variants: insert new SKUs; for existing SKUs update only RAM, colour hex,
-- MRP (real India launch MRP) and the sample selling price. SKUs, colour
-- names and storage sizes are never changed.
INSERT INTO product_variants
    (product_id, sku, ram_gb, storage_gb, option_label, color_name, color_hex, mrp, price)
SELECT p.id, v.sku, v.ram_gb::integer, v.storage_gb::integer, v.option_label::varchar,
       v.color_name, v.color_hex, v.mrp, v.price
FROM (VALUES
{ROW_SEP.join(rows)}
) AS v (product_slug, sku, ram_gb, storage_gb, option_label, color_name, color_hex, mrp, price)
JOIN products AS p ON p.slug = v.product_slug
ON CONFLICT (sku) DO UPDATE
SET ram_gb    = EXCLUDED.ram_gb,
    color_hex = EXCLUDED.color_hex,
    mrp       = EXCLUDED.mrp,
    price     = EXCLUDED.price;
"""
    return sql, all_skus


def inventory_sql(batch: dict, all_skus: list[tuple[str, str]]) -> str:
    if batch.get("skipInventory"):
        return "\n-- Inventory: unchanged. These products already have stock rows.\n"
    by_product: dict[str, list[str]] = {}
    for slug, sku in all_skus:
        by_product.setdefault(slug, []).append(sku)
    rows = []
    for slug, skus in by_product.items():
        stock = sample_stock(skus, slug)
        for (sku, store), qty in stock.items():
            reserved = 1 if qty >= 5 else 0
            rows.append(f"    ({q(sku)}, {q(store)}, {qty}, {reserved})")
    return f"""
-- Inventory (SAMPLE quantities) for each SKU in each DEV- store. Mix of out
-- of stock, 1-2 units and healthy stock. ON CONFLICT DO NOTHING: a stock
-- row that already exists is never changed, so re-running is harmless.
INSERT INTO inventory (variant_id, store_id, quantity_on_hand, quantity_reserved)
SELECT pv.id, s.id, v.on_hand, v.reserved
FROM (VALUES
{ROW_SEP.join(rows)}
) AS v (sku, store_code, on_hand, reserved)
JOIN product_variants AS pv ON pv.sku = v.sku
JOIN stores AS s ON s.store_code = v.store_code
ON CONFLICT (variant_id, store_id) DO NOTHING;
"""


def compatibility_sql(batch: dict) -> str:
    rows = [
        f"    ({q(p['slug'])}, {q(phone)})"
        for p in batch["products"]
        for phone in p["real"].get("compatibleWith", [])
    ]
    if not rows:
        return ""
    return f"""
-- Which phones each accessory is made for
INSERT INTO product_compatibility (accessory_product_id, phone_product_id)
SELECT a.id, ph.id
FROM (VALUES
{ROW_SEP.join(rows)}
) AS v (accessory_slug, phone_slug)
JOIN products AS a  ON a.slug  = v.accessory_slug
JOIN products AS ph ON ph.slug = v.phone_slug
ON CONFLICT DO NOTHING;
"""


def verify_sql(batch: dict) -> str:
    slugs = ", ".join(q(p["slug"]) for p in batch["products"])
    return f"""
COMMIT;

-- -----------------------------------------------------------------------------
-- Verification (read-only)
-- -----------------------------------------------------------------------------
SELECT p.brand, p.name, p.is_new_arrival AS new,
       count(DISTINCT v.id) AS variants,
       min(v.price) AS from_price,
       coalesce(sum(i.quantity_available), 0) AS units
FROM products AS p
JOIN product_variants AS v ON v.product_id = p.id
LEFT JOIN inventory AS i ON i.variant_id = v.id
WHERE p.slug IN ({slugs})
GROUP BY p.id, p.brand, p.name, p.is_new_arrival
ORDER BY p.id;
"""


def build(batch: dict) -> str:
    variants, all_skus = variants_sql(batch)
    return (
        header(batch)
        + categories_sql(batch)
        + products_sql(batch)
        + variants
        + inventory_sql(batch, all_skus)
        + compatibility_sql(batch)
        + verify_sql(batch)
    )


def main() -> int:
    batches = []
    for path in sorted(HERE.glob("batch_*.json")):
        batch = json.loads(path.read_text(encoding="utf-8"))
        batch["jsonFile"] = path.name
        batches.append(batch)
    known = {p["slug"] for b in batches for p in b["products"]}
    for batch in batches:
        validate(batch, known)
        out = SEEDS / batch["seedFile"]
        out.write_text(build(batch), encoding="utf-8", newline="\n")
        count = sum(len(expand_variants(p)) for p in batch["products"])
        print(f"{out.relative_to(SEEDS.parent.parent)}: {len(batch['products'])} products, {count} variants")
    return 0


if __name__ == "__main__":
    sys.exit(main())
