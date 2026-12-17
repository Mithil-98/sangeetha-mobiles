-- =============================================================================
-- Migration 003: Create customer accounts
-- Project : Sangeetha Mobiles portfolio project (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
-- Requires: migration 001 (set_updated_at()) and migration 002 (orders)
--
-- Creates: customers, customer_sessions
-- Changes: orders gets an optional customer_id column (empty for guest
--          orders, including every order placed before this migration)
--
-- Existing catalogue and order data are kept as they are.
--
-- Run once, with psql, stopping on the first error:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 003_create_accounts_schema.sql
--
-- Runs in one transaction: either everything below is applied, or nothing.
-- Running it a second time fails with "relation already exists" and changes
-- nothing.
--
-- Security notes:
--   - Passwords are never stored. password_hash holds an Argon2id hash,
--     made by the API, which can't be turned back into the password.
--   - Sign-in tokens are never stored either. The browser keeps the random
--     token in a cookie; the database keeps only its SHA-256 hash, so
--     someone who reads this table still can't sign in as anyone.
--   - Development database: only fictional test accounts should be created.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- customers: one row per account.
-- -----------------------------------------------------------------------------
CREATE TABLE customers (
    id              bigint        GENERATED ALWAYS AS IDENTITY,
    full_name       varchar(100)  NOT NULL,
    -- Stored trimmed and in lower case, so "Asha@Example.com" and
    -- "asha@example.com" are the same account.
    email           varchar(254)  NOT NULL,
    password_hash   text          NOT NULL,
    created_at      timestamptz   NOT NULL DEFAULT now(),
    updated_at      timestamptz   NOT NULL DEFAULT now(),

    CONSTRAINT customers_pkey PRIMARY KEY (id),
    CONSTRAINT customers_email_key UNIQUE (email),
    CONSTRAINT customers_full_name_check CHECK (length(btrim(full_name)) >= 2),
    CONSTRAINT customers_email_lower_check CHECK (email = lower(btrim(email))),
    CONSTRAINT customers_email_format_check CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    -- Argon2 hashes start with "$argon2"; this stops a plain password
    -- being saved here by mistake.
    CONSTRAINT customers_password_hash_check CHECK (password_hash LIKE '$argon2%')
);

CREATE TRIGGER customers_set_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- customer_sessions: one row per signed-in browser. Signing out deletes it.
-- -----------------------------------------------------------------------------
CREATE TABLE customer_sessions (
    id              bigint        GENERATED ALWAYS AS IDENTITY,
    customer_id     bigint        NOT NULL,
    -- SHA-256 of the cookie token (32 bytes), never the token itself.
    token_hash      bytea         NOT NULL,
    created_at      timestamptz   NOT NULL DEFAULT now(),
    expires_at      timestamptz   NOT NULL,

    CONSTRAINT customer_sessions_pkey PRIMARY KEY (id),
    CONSTRAINT customer_sessions_token_hash_key UNIQUE (token_hash),
    CONSTRAINT customer_sessions_customer_fkey FOREIGN KEY (customer_id)
        REFERENCES customers (id) ON DELETE CASCADE,
    CONSTRAINT customer_sessions_token_hash_check CHECK (octet_length(token_hash) = 32),
    CONSTRAINT customer_sessions_expiry_check CHECK (expires_at > created_at)
);

CREATE INDEX customer_sessions_customer_id_idx ON customer_sessions (customer_id);

-- -----------------------------------------------------------------------------
-- orders.customer_id: which account placed the order. Empty (NULL) for guest
-- checkout. If an account is ever deleted, its orders stay, as guest orders.
-- -----------------------------------------------------------------------------
ALTER TABLE orders
    ADD COLUMN customer_id bigint
        CONSTRAINT orders_customer_fkey REFERENCES customers (id) ON DELETE SET NULL;

CREATE INDEX orders_customer_id_idx ON orders (customer_id, created_at DESC);

COMMIT;

-- -----------------------------------------------------------------------------
-- Rollback (only if you need to undo this migration; deletes all accounts):
--   BEGIN;
--   DROP INDEX orders_customer_id_idx;
--   ALTER TABLE orders DROP COLUMN customer_id;
--   DROP TABLE customer_sessions;
--   DROP TABLE customers;
--   COMMIT;
-- -----------------------------------------------------------------------------
