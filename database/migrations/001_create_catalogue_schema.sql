-- =============================================================================
-- Migration 001: Create catalogue schema
-- Project : Sangeetha Mobiles e-commerce redevelopment (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
--
-- Creates: categories, products, product_variants, product_images,
--          stores, inventory  (+ a shared updated_at trigger function)
--
-- Run once, with psql, stopping on the first error:
--   psql -U <user> -d sangeetha_dev -v ON_ERROR_STOP=1 -f 001_create_catalogue_schema.sql
--
-- The whole migration runs inside one transaction: either every object is
-- created, or (on any error) nothing is.
--
-- Naming conventions used throughout:
--   tables        plural snake_case         (products, product_variants)
--   primary key   id                        (except inventory, see below)
--   foreign key   <singular_table>_id       (product_id, store_id)
--   constraints   pk_ / fk_ / uq_ / ck_ prefix + table + purpose
--   indexes       ix_ (normal) / uq_ (unique) prefix + table + columns
--   triggers      trg_<table>_set_updated_at
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Shared trigger function: keeps updated_at current on every UPDATE.
-- (A DEFAULT only applies on INSERT, so a trigger is needed for updates.)
-- -----------------------------------------------------------------------------
CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION set_updated_at() IS
    'Trigger function: sets updated_at to now() before each row update.';


-- -----------------------------------------------------------------------------
-- 1. categories
--    Self-referencing (parent_id) so we can nest: Mobiles > Smartphones.
-- -----------------------------------------------------------------------------
CREATE TABLE categories (
    id           bigint       GENERATED ALWAYS AS IDENTITY,
    parent_id    bigint,
    name         varchar(100) NOT NULL,
    slug         varchar(120) NOT NULL,
    description  text,
    sort_order   integer      NOT NULL DEFAULT 0,
    is_active    boolean      NOT NULL DEFAULT true,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT pk_categories PRIMARY KEY (id),
    CONSTRAINT fk_categories_parent
        FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT uq_categories_slug UNIQUE (slug),
    CONSTRAINT ck_categories_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ck_categories_slug_format
        CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT ck_categories_not_own_parent
        CHECK (parent_id IS NULL OR parent_id <> id),
    CONSTRAINT ck_categories_sort_order CHECK (sort_order >= 0)
);

COMMENT ON TABLE categories IS
    'Catalogue categories. parent_id allows a category tree.';


-- -----------------------------------------------------------------------------
-- 2. products
--    The "model" a customer browses (e.g. iPhone 16). Purchasable options
--    (storage, colour, price, SKU) live in product_variants.
-- -----------------------------------------------------------------------------
CREATE TABLE products (
    id                 bigint       GENERATED ALWAYS AS IDENTITY,
    category_id        bigint       NOT NULL,
    brand              varchar(100) NOT NULL,
    name               varchar(200) NOT NULL,
    slug               varchar(220) NOT NULL,
    short_description  varchar(500),
    description        text,
    is_active          boolean      NOT NULL DEFAULT true,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT pk_products PRIMARY KEY (id),
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT uq_products_slug UNIQUE (slug),
    CONSTRAINT ck_products_brand_not_blank CHECK (btrim(brand) <> ''),
    CONSTRAINT ck_products_name_not_blank  CHECK (btrim(name) <> ''),
    CONSTRAINT ck_products_slug_format
        CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

COMMENT ON TABLE products IS
    'A sellable model (e.g. iPhone 16). Prices and SKUs are on product_variants.';


-- -----------------------------------------------------------------------------
-- 3. product_variants
--    One row per purchasable combination (storage x colour). Has its own SKU
--    and price. Future cart_items / order_items will reference this table.
-- -----------------------------------------------------------------------------
CREATE TABLE product_variants (
    id             bigint        GENERATED ALWAYS AS IDENTITY,
    product_id     bigint        NOT NULL,
    sku            varchar(64)   NOT NULL,
    storage_gb     integer,                 -- NULL for items without storage
    color_name     varchar(50),             -- NULL for items without colour
    color_hex      char(7),                 -- e.g. #1C1C1E, for UI swatches
    mrp            numeric(12,2) NOT NULL,  -- maximum retail price
    price          numeric(12,2) NOT NULL,  -- our selling price
    currency_code  char(3)       NOT NULL DEFAULT 'INR',
    is_active      boolean       NOT NULL DEFAULT true,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    updated_at     timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT pk_product_variants PRIMARY KEY (id),
    CONSTRAINT fk_product_variants_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT,

    -- No duplicate SKUs. Combined with the upper-case-only format check
    -- below, 'abc-1' and 'ABC-1' can never both exist.
    CONSTRAINT uq_product_variants_sku UNIQUE (sku),

    -- The same product cannot have two identical storage/colour combinations.
    -- NULLS NOT DISTINCT treats NULL = NULL here, so two "no colour" rows for
    -- the same storage are also blocked.
    CONSTRAINT uq_product_variants_options
        UNIQUE NULLS NOT DISTINCT (product_id, storage_gb, color_name),

    CONSTRAINT ck_product_variants_sku_format
        CHECK (sku ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
    CONSTRAINT ck_product_variants_storage
        CHECK (storage_gb IS NULL OR storage_gb > 0),
    CONSTRAINT ck_product_variants_color_name_not_blank
        CHECK (color_name IS NULL OR btrim(color_name) <> ''),
    CONSTRAINT ck_product_variants_color_hex
        CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-F]{6}$'),
    CONSTRAINT ck_product_variants_color_hex_needs_name
        CHECK (color_hex IS NULL OR color_name IS NOT NULL),
    CONSTRAINT ck_product_variants_mrp   CHECK (mrp > 0),
    CONSTRAINT ck_product_variants_price CHECK (price > 0 AND price <= mrp),
    CONSTRAINT ck_product_variants_currency
        CHECK (currency_code ~ '^[A-Z]{3}$')
);

COMMENT ON TABLE product_variants IS
    'Purchasable option of a product (storage x colour) with its own SKU and price.';
COMMENT ON COLUMN product_variants.price IS
    'Current selling price. Orders must copy this value when placed, not reference it.';


-- -----------------------------------------------------------------------------
-- 4. product_images
--    Ordered gallery per product. color_name is optional:
--      NULL     -> image applies to every colour of the product
--      'Pink'   -> image only shown when the Pink colour is selected
--    Images usually differ by colour, not by storage, so linking to a colour
--    avoids storing the same photo once per storage size.
-- -----------------------------------------------------------------------------
CREATE TABLE product_images (
    id          bigint        GENERATED ALWAYS AS IDENTITY,
    product_id  bigint        NOT NULL,
    color_name  varchar(50),
    image_url   varchar(2048) NOT NULL,
    alt_text    varchar(255)  NOT NULL,   -- required for accessibility
    sort_order  integer       NOT NULL DEFAULT 0,
    is_primary  boolean       NOT NULL DEFAULT false,
    created_at  timestamptz   NOT NULL DEFAULT now(),
    updated_at  timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT pk_product_images PRIMARY KEY (id),
    -- Images have no meaning without their product, so they are removed with it.
    CONSTRAINT fk_product_images_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,

    -- Each position in a gallery is used once. DEFERRABLE lets you swap two
    -- images' positions inside one transaction (checked at COMMIT if you run
    -- SET CONSTRAINTS uq_product_images_gallery_order DEFERRED first).
    CONSTRAINT uq_product_images_gallery_order
        UNIQUE NULLS NOT DISTINCT (product_id, color_name, sort_order)
        DEFERRABLE INITIALLY IMMEDIATE,

    CONSTRAINT ck_product_images_url_https CHECK (image_url ~ '^https://'),
    CONSTRAINT ck_product_images_alt_text_not_blank CHECK (btrim(alt_text) <> ''),
    CONSTRAINT ck_product_images_color_name_not_blank
        CHECK (color_name IS NULL OR btrim(color_name) <> ''),
    CONSTRAINT ck_product_images_sort_order CHECK (sort_order >= 0)
);

-- At most ONE primary image per product gallery (and per colour gallery).
CREATE UNIQUE INDEX uq_product_images_one_primary
    ON product_images (product_id, color_name) NULLS NOT DISTINCT
    WHERE is_primary;

COMMENT ON TABLE product_images IS
    'Ordered product gallery. color_name NULL = shared by all colours.';


-- -----------------------------------------------------------------------------
-- 5. stores
-- -----------------------------------------------------------------------------
CREATE TABLE stores (
    id             bigint        GENERATED ALWAYS AS IDENTITY,
    store_code     varchar(20)   NOT NULL,
    name           varchar(150)  NOT NULL,
    address_line1  varchar(200)  NOT NULL,
    address_line2  varchar(200),
    city           varchar(100)  NOT NULL,
    state          varchar(100)  NOT NULL,
    postal_code    varchar(10)   NOT NULL,
    country_code   char(2)       NOT NULL DEFAULT 'IN',
    phone          varchar(20),
    latitude       numeric(9,6),
    longitude      numeric(9,6),
    is_active      boolean       NOT NULL DEFAULT true,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    updated_at     timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT pk_stores PRIMARY KEY (id),
    CONSTRAINT uq_stores_store_code UNIQUE (store_code),
    CONSTRAINT ck_stores_store_code_format
        CHECK (store_code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
    CONSTRAINT ck_stores_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ck_stores_country_code CHECK (country_code ~ '^[A-Z]{2}$'),
    -- Indian PIN codes are 6 digits and never start with 0.
    CONSTRAINT ck_stores_postal_code_in
        CHECK (country_code <> 'IN' OR postal_code ~ '^[1-9][0-9]{5}$'),
    CONSTRAINT ck_stores_phone_format
        CHECK (phone IS NULL OR phone ~ '^\+?[0-9][0-9 ]{6,19}$'),
    CONSTRAINT ck_stores_latitude
        CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT ck_stores_longitude
        CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    CONSTRAINT ck_stores_coordinates_pair
        CHECK ((latitude IS NULL) = (longitude IS NULL))
);

COMMENT ON TABLE stores IS 'Physical stores / warehouses that hold stock.';


-- -----------------------------------------------------------------------------
-- 6. inventory
--    Stock of one variant in one store. The pair (variant_id, store_id) is
--    the natural primary key: there is exactly one stock row per pair.
--    quantity_reserved supports future carts/orders (stock held but not
--    yet shipped).
-- -----------------------------------------------------------------------------
CREATE TABLE inventory (
    variant_id          bigint      NOT NULL,
    store_id            bigint      NOT NULL,
    quantity_on_hand    integer     NOT NULL DEFAULT 0,
    quantity_reserved   integer     NOT NULL DEFAULT 0,
    quantity_available  integer     GENERATED ALWAYS AS
                                    (quantity_on_hand - quantity_reserved) STORED,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT pk_inventory PRIMARY KEY (variant_id, store_id),
    CONSTRAINT fk_inventory_variant
        FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE RESTRICT,
    CONSTRAINT fk_inventory_store
        FOREIGN KEY (store_id) REFERENCES stores (id) ON DELETE RESTRICT,
    CONSTRAINT ck_inventory_on_hand  CHECK (quantity_on_hand >= 0),
    CONSTRAINT ck_inventory_reserved CHECK (quantity_reserved >= 0),
    CONSTRAINT ck_inventory_reserved_le_on_hand
        CHECK (quantity_reserved <= quantity_on_hand)
);

COMMENT ON TABLE inventory IS
    'Stock per (variant, store). quantity_available is computed automatically.';


-- -----------------------------------------------------------------------------
-- Indexes
-- PostgreSQL automatically indexes PRIMARY KEY and UNIQUE columns, but NOT
-- foreign key columns. We add indexes for foreign keys and common filters.
--
-- Already covered by existing constraints (so no extra index needed):
--   product_variants.product_id  -> leading column of uq_product_variants_options
--   product_images.product_id    -> leading column of uq_product_images_gallery_order
--   inventory.variant_id         -> leading column of pk_inventory
-- -----------------------------------------------------------------------------
CREATE INDEX ix_categories_parent_id ON categories (parent_id);
CREATE INDEX ix_products_category_id ON products (category_id);
CREATE INDEX ix_products_brand       ON products (brand);
CREATE INDEX ix_inventory_store_id   ON inventory (store_id);
CREATE INDEX ix_stores_city          ON stores (city);


-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------
CREATE TRIGGER trg_categories_set_updated_at
    BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_products_set_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_product_variants_set_updated_at
    BEFORE UPDATE ON product_variants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_product_images_set_updated_at
    BEFORE UPDATE ON product_images
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_stores_set_updated_at
    BEFORE UPDATE ON stores
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_inventory_set_updated_at
    BEFORE UPDATE ON inventory
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;


-- =============================================================================
-- ROLLBACK (manual, development only) - undoes this migration.
-- Left commented out on purpose. Drops ALL catalogue data.
-- =============================================================================
-- BEGIN;
-- DROP TABLE IF EXISTS inventory, product_images, product_variants,
--                      stores, products, categories;
-- DROP FUNCTION IF EXISTS set_updated_at();
-- COMMIT;
