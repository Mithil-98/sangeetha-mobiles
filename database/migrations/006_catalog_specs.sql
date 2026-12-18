-- =============================================================================
-- Migration 006: Catalogue foundation (specs, RAM, accessory options)
-- Project : Sangeetha Mobiles portfolio project (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
-- Requires: migrations 001-005
--
-- ADDITIVE ONLY. No table is dropped, no row is changed or deleted, and every
-- existing SKU (e.g. DEV-IP16P-128-BTI) stays exactly as it is.
--
-- Adds:
--   products.specs                 real specifications as one JSON object
--                                  (display, chipset, cameras, battery ...)
--   products.spec_sources          the pages those specs were checked against
--   products.is_new_arrival        sample "New" flag (dev data)
--   products.launched_in_india_on  India launch date, when known
--   product_variants.ram_gb        RAM of the option (NULL = not published /
--                                  not applicable, e.g. iPhones, accessories)
--   product_variants.option_label  a non-colour, non-storage option such as
--                                  the phone a case fits ("iPhone 16") or a
--                                  cable length ("1 m"); NULL for phones
--   product_compatibility          which phones an accessory is made for
--
-- One constraint is REPLACED (not removed): uq_product_variants_options was
-- unique on (product, storage, colour). Budget phones sell several RAM sizes
-- with the same storage (4+128, 6+128, 8+128) and a case comes in one colour
-- for several phones, so the new key also includes ram_gb and option_label.
-- Every row that was valid before is still valid (the new key is wider).
--
-- Run once, as a database owner, stopping on the first error:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/migrations/006_catalog_specs.sql
-- Then grant read access to the API role:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/roles/005_grant_api_catalog.sql
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. products
-- -----------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN specs                jsonb,
    ADD COLUMN spec_sources         jsonb,
    ADD COLUMN is_new_arrival       boolean NOT NULL DEFAULT false,
    ADD COLUMN launched_in_india_on date;

ALTER TABLE products
    ADD CONSTRAINT ck_products_specs_object
        CHECK (specs IS NULL OR jsonb_typeof(specs) = 'object'),
    ADD CONSTRAINT ck_products_spec_sources_array
        CHECK (spec_sources IS NULL OR jsonb_typeof(spec_sources) = 'array');

COMMENT ON COLUMN products.specs IS
    'Manufacturer specifications (JSON object). Unverified values are left out, never guessed.';
COMMENT ON COLUMN products.spec_sources IS
    'JSON array of {url, usedFor}: the public pages the specs were checked against.';
COMMENT ON COLUMN products.is_new_arrival IS
    'Sample "New arrival" flag for development data, not a real launch claim.';

-- Only a handful of products are new arrivals, so a small partial index.
CREATE INDEX ix_products_new_arrival ON products (id) WHERE is_new_arrival;


-- -----------------------------------------------------------------------------
-- 2. product_variants
-- -----------------------------------------------------------------------------
ALTER TABLE product_variants
    ADD COLUMN ram_gb       integer,
    ADD COLUMN option_label varchar(60);

ALTER TABLE product_variants
    ADD CONSTRAINT ck_product_variants_ram
        CHECK (ram_gb IS NULL OR ram_gb > 0),
    ADD CONSTRAINT ck_product_variants_option_label_not_blank
        CHECK (option_label IS NULL OR btrim(option_label) <> '');

-- Replace the option key with a wider one (see header). Same name, so the
-- rest of the schema and documentation stay correct.
ALTER TABLE product_variants
    DROP CONSTRAINT uq_product_variants_options;
ALTER TABLE product_variants
    ADD CONSTRAINT uq_product_variants_options
        UNIQUE NULLS NOT DISTINCT (product_id, ram_gb, storage_gb, color_name, option_label);

COMMENT ON COLUMN product_variants.ram_gb IS
    'RAM in GB for this option; NULL when not officially published or not applicable.';
COMMENT ON COLUMN product_variants.option_label IS
    'Extra option such as the phone an accessory fits or a cable length; NULL for phones.';


-- -----------------------------------------------------------------------------
-- 3. product_compatibility: accessory -> phone it is made for
-- -----------------------------------------------------------------------------
CREATE TABLE product_compatibility (
    accessory_product_id  bigint      NOT NULL,
    phone_product_id      bigint      NOT NULL,
    created_at            timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT pk_product_compatibility
        PRIMARY KEY (accessory_product_id, phone_product_id),
    CONSTRAINT fk_product_compatibility_accessory
        FOREIGN KEY (accessory_product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_product_compatibility_phone
        FOREIGN KEY (phone_product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT ck_product_compatibility_not_self
        CHECK (accessory_product_id <> phone_product_id)
);

CREATE INDEX ix_product_compatibility_phone ON product_compatibility (phone_product_id);

COMMENT ON TABLE product_compatibility IS
    'Which phones an accessory is made for (cases, chargers, cables ...).';

COMMIT;


-- =============================================================================
-- ROLLBACK (manual, development only). Left commented out on purpose.
-- Run only after removing variants that differ only by RAM or option.
-- =============================================================================
-- BEGIN;
-- DROP TABLE IF EXISTS product_compatibility;
-- ALTER TABLE product_variants DROP CONSTRAINT uq_product_variants_options;
-- ALTER TABLE product_variants ADD CONSTRAINT uq_product_variants_options
--     UNIQUE NULLS NOT DISTINCT (product_id, storage_gb, color_name);
-- ALTER TABLE product_variants DROP COLUMN option_label, DROP COLUMN ram_gb;
-- DROP INDEX IF EXISTS ix_products_new_arrival;
-- ALTER TABLE products DROP COLUMN launched_in_india_on, DROP COLUMN is_new_arrival,
--                      DROP COLUMN spec_sources, DROP COLUMN specs;
-- COMMIT;
