-- =============================================================================
-- Migration 002: Create orders schema
-- Project : Sangeetha Mobiles portfolio project (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
-- Requires: migration 001 (uses product_variants and set_updated_at())
--
-- Creates: orders, order_items
--
-- Only ADDS new tables. Existing catalogue tables and data are not changed.
--
-- Run once, with psql, stopping on the first error:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 002_create_orders_schema.sql
--
-- Runs in one transaction: either both tables are created, or nothing is.
-- Running it a second time fails with "relation already exists" and changes
-- nothing.
--
-- Privacy note: orders hold names, phone numbers and addresses. This is a
-- development database for a portfolio project, so only fictional test
-- details should ever be entered. Database contents are never committed.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- orders: one row per placed order, with the delivery details and the totals
-- the server calculated at the moment the order was placed.
-- -----------------------------------------------------------------------------
CREATE TABLE orders (
    id              bigint        GENERATED ALWAYS AS IDENTITY,
    -- Public reference shown to the customer, e.g. SM-7K3Q9PXD.
    -- Random (not 1, 2, 3...) so order numbers can't be guessed in sequence.
    order_number    varchar(20)   NOT NULL,
    status          varchar(20)   NOT NULL DEFAULT 'placed',

    -- Contact details
    customer_name   varchar(100)  NOT NULL,
    phone           varchar(10)   NOT NULL,
    email           varchar(254),

    -- Delivery address (India)
    address_line1   varchar(200)  NOT NULL,
    address_line2   varchar(200),
    city            varchar(100)  NOT NULL,
    state           varchar(100)  NOT NULL,
    postal_code     char(6)       NOT NULL,

    -- Money, in rupees. Copied totals, so an order never changes if catalogue
    -- prices change later.
    mrp_total       numeric(12,2) NOT NULL,
    discount_total  numeric(12,2) NOT NULL,
    subtotal        numeric(12,2) NOT NULL,
    delivery_fee    numeric(12,2) NOT NULL DEFAULT 0,
    total           numeric(12,2) NOT NULL,
    currency_code   char(3)       NOT NULL DEFAULT 'INR',

    created_at      timestamptz   NOT NULL DEFAULT now(),
    updated_at      timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT pk_orders PRIMARY KEY (id),
    CONSTRAINT uq_orders_order_number UNIQUE (order_number),
    CONSTRAINT ck_orders_order_number_format
        CHECK (order_number ~ '^SM-[A-Z0-9]{8}$'),
    CONSTRAINT ck_orders_status
        CHECK (status IN ('placed', 'confirmed', 'shipped', 'delivered', 'cancelled')),
    CONSTRAINT ck_orders_customer_name_not_blank
        CHECK (length(btrim(customer_name)) >= 2),
    -- Indian mobile number: 10 digits starting with 6, 7, 8 or 9
    CONSTRAINT ck_orders_phone_format
        CHECK (phone ~ '^[6-9][0-9]{9}$'),
    CONSTRAINT ck_orders_email_format
        CHECK (email IS NULL OR email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    -- Indian PIN code: 6 digits, not starting with 0
    CONSTRAINT ck_orders_postal_code_format
        CHECK (postal_code ~ '^[1-9][0-9]{5}$'),
    CONSTRAINT ck_orders_amounts_not_negative
        CHECK (mrp_total >= 0 AND discount_total >= 0 AND subtotal >= 0
               AND delivery_fee >= 0 AND total >= 0),
    -- The totals must add up
    CONSTRAINT ck_orders_discount_adds_up
        CHECK (subtotal = mrp_total - discount_total),
    CONSTRAINT ck_orders_total_adds_up
        CHECK (total = subtotal + delivery_fee),
    CONSTRAINT ck_orders_currency_inr
        CHECK (currency_code = 'INR')
);

COMMENT ON TABLE orders IS
    'Customer orders (development data only). Totals are calculated by the API.';

CREATE INDEX ix_orders_created_at ON orders (created_at);


-- -----------------------------------------------------------------------------
-- order_items: the phones in an order. Product details and prices are copied
-- in, so the order still shows what was bought even if the catalogue changes.
-- -----------------------------------------------------------------------------
CREATE TABLE order_items (
    id              bigint        GENERATED ALWAYS AS IDENTITY,
    order_id        bigint        NOT NULL,
    variant_id      bigint        NOT NULL,

    sku             varchar(64)   NOT NULL,
    brand           varchar(100)  NOT NULL,
    product_name    varchar(200)  NOT NULL,
    color_name      varchar(50),
    storage_gb      integer,

    unit_mrp        numeric(12,2) NOT NULL,
    unit_price      numeric(12,2) NOT NULL,
    quantity        integer       NOT NULL,
    line_total      numeric(12,2) NOT NULL,

    created_at      timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT pk_order_items PRIMARY KEY (id),
    -- Deleting an order removes its lines too
    CONSTRAINT fk_order_items_order
        FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    -- A variant that appears in an order can't be deleted from the catalogue
    -- (it can still be switched off with is_active = false)
    CONSTRAINT fk_order_items_variant
        FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE RESTRICT,
    -- Each variant appears at most once per order; quantity covers repeats
    CONSTRAINT uq_order_items_order_variant UNIQUE (order_id, variant_id),
    -- Same limit as the website: at most 5 of one phone per order
    CONSTRAINT ck_order_items_quantity_range
        CHECK (quantity BETWEEN 1 AND 5),
    CONSTRAINT ck_order_items_prices_valid
        CHECK (unit_price >= 0 AND unit_price <= unit_mrp),
    CONSTRAINT ck_order_items_line_total_adds_up
        CHECK (line_total = unit_price * quantity)
);

COMMENT ON TABLE order_items IS
    'Lines of an order, with product details and prices copied at order time.';

CREATE INDEX ix_order_items_variant_id ON order_items (variant_id);
-- (order_id is already covered by the unique constraint's index)


CREATE TRIGGER trg_orders_set_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- -----------------------------------------------------------------------------
-- Rollback (for development only; deletes all orders). Not run automatically.
-- -----------------------------------------------------------------------------
-- BEGIN;
-- DROP TABLE IF EXISTS order_items;
-- DROP TABLE IF EXISTS orders;
-- COMMIT;
