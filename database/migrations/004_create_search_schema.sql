-- =============================================================================
-- Migration 004: Search ranking indexes and anonymous search analytics
-- Project : Sangeetha Mobiles portfolio project (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
-- Requires: migration 001 (products, product_variants)
--
-- Adds:
--   - pg_trgm, for typo-tolerant matching
--   - products.search_tsv and product_variants.search_tsv: weighted
--     full-text documents, GENERATED ... STORED (PostgreSQL 19 makes
--     generated columns VIRTUAL unless STORED is written, and only STORED
--     columns can be indexed this way)
--   - GIN indexes for full text and for trigram similarity
--   - search_events and search_clicks: anonymous search logs
--
-- Changes no existing rows. Adding a STORED column rewrites products and
-- product_variants once (a few dozen rows in development).
--
-- Why two documents and not one: a generated column can only read columns
-- of its own table. Brand, name and descriptions live on products; SKU,
-- colour and storage live on product_variants. So each table gets its own
-- document and index, and search combines them in the query. Category
-- names (a handful of rows) are matched at query time without an index;
-- a trigger-maintained column would be needed only if that ever grows.
--
-- 'simple' text search config: no stemming and no stop words, so SKUs and
-- model codes ("DEV-IP16-128-PNK", "S25") are kept exactly as written.
--
-- Privacy: the log tables hold the search text and what was clicked, and
-- nothing about who searched: no account, session, IP address or device.
-- Times are timestamptz (stored as UTC).
--
-- Run once as the postgres superuser, stopping on the first error:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 004_create_search_schema.sql
-- Then grant the API access with database/roles/004_grant_api_search.sql.
--
-- Runs in one transaction: everything below is applied, or nothing.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- 1. Full-text documents
--    Weights: A = brand, name, SKU   B = colour, storage
--             C = short description  D = description
-- -----------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN search_tsv tsvector
        GENERATED ALWAYS AS (
            setweight(to_tsvector('simple', brand), 'A') ||
            setweight(to_tsvector('simple', name), 'A') ||
            setweight(to_tsvector('simple', coalesce(short_description, '')), 'C') ||
            setweight(to_tsvector('simple', coalesce(description, '')), 'D')
        ) STORED;

ALTER TABLE product_variants
    ADD COLUMN search_tsv tsvector
        GENERATED ALWAYS AS (
            setweight(to_tsvector('simple', sku), 'A') ||
            -- "DEV IP16 128 PNK" as separate words too, so part of a SKU matches
            setweight(to_tsvector('simple', replace(sku, '-', ' ')), 'A') ||
            setweight(to_tsvector('simple', coalesce(color_name, '')), 'B') ||
            setweight(to_tsvector('simple',
                coalesce(storage_gb::text || ' ' || storage_gb::text || 'gb', '')), 'B')
        ) STORED;

COMMENT ON COLUMN products.search_tsv IS
    'Generated full-text document (simple config): brand, name, descriptions. Read-only.';
COMMENT ON COLUMN product_variants.search_tsv IS
    'Generated full-text document (simple config): SKU, colour, storage. Read-only.';

-- -----------------------------------------------------------------------------
-- 2. Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX ix_products_search_tsv
    ON products USING gin (search_tsv);
CREATE INDEX ix_product_variants_search_tsv
    ON product_variants USING gin (search_tsv);

-- Typo tolerance: similarity() / word_similarity() on "brand name"
CREATE INDEX ix_products_brand_name_trgm
    ON products USING gin (lower(brand || ' ' || name) gin_trgm_ops);
-- Partial SKUs and SKU typos
CREATE INDEX ix_product_variants_sku_trgm
    ON product_variants USING gin (sku gin_trgm_ops);
-- Colour filters and facets compare lower(color_name): pink = Pink
CREATE INDEX ix_product_variants_color_name_lower
    ON product_variants (lower(color_name));

-- -----------------------------------------------------------------------------
-- 3. search_events: one row per search (anonymous)
-- -----------------------------------------------------------------------------
CREATE TABLE search_events (
    id                bigint       GENERATED ALWAYS AS IDENTITY,
    query             varchar(100) NOT NULL,   -- as typed (trimmed)
    normalized_query  varchar(200) NOT NULL,   -- after the normaliser
    corrected_query   varchar(200),            -- typo correction shown, if any
    result_count      integer      NOT NULL,
    is_zero_result    boolean      GENERATED ALWAYS AS (result_count = 0) STORED,
    search_mode       varchar(10)  NOT NULL DEFAULT 'smart',
    source            varchar(20)  NOT NULL DEFAULT 'results_page',
    created_at        timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT pk_search_events PRIMARY KEY (id),
    CONSTRAINT ck_search_events_query_not_blank CHECK (btrim(query) <> ''),
    CONSTRAINT ck_search_events_normalized_query_not_blank
        CHECK (btrim(normalized_query) <> ''),
    CONSTRAINT ck_search_events_result_count CHECK (result_count >= 0),
    CONSTRAINT ck_search_events_search_mode CHECK (search_mode IN ('smart', 'strict')),
    CONSTRAINT ck_search_events_source CHECK (source IN ('results_page', 'spotlight'))
);

COMMENT ON TABLE search_events IS
    'Anonymous search log: the text searched and how many results it found. No personal data, account, session or IP address.';

CREATE INDEX ix_search_events_created_at ON search_events (created_at);
CREATE INDEX ix_search_events_normalized_query
    ON search_events (normalized_query, created_at);
CREATE INDEX ix_search_events_zero_result
    ON search_events (created_at) WHERE is_zero_result;

-- -----------------------------------------------------------------------------
-- 4. search_clicks: which result was opened, and at what position (anonymous)
-- -----------------------------------------------------------------------------
CREATE TABLE search_clicks (
    id                bigint       GENERATED ALWAYS AS IDENTITY,
    search_event_id   bigint,                  -- the search it came from, if known
    query             varchar(100) NOT NULL,
    normalized_query  varchar(200) NOT NULL,
    product_id        bigint       NOT NULL,
    variant_id        bigint,                  -- when a specific option was clicked
    sku               varchar(64),
    result_position   smallint     NOT NULL,   -- 1 = first result
    created_at        timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT pk_search_clicks PRIMARY KEY (id),
    CONSTRAINT fk_search_clicks_search_event
        FOREIGN KEY (search_event_id) REFERENCES search_events (id) ON DELETE SET NULL,
    -- Logs never block catalogue changes: they go with the product.
    CONSTRAINT fk_search_clicks_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_search_clicks_variant
        FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL,
    CONSTRAINT ck_search_clicks_query_not_blank CHECK (btrim(query) <> ''),
    CONSTRAINT ck_search_clicks_result_position CHECK (result_position BETWEEN 1 AND 500)
);

COMMENT ON TABLE search_clicks IS
    'Anonymous click log for search results (query, product, position). No personal data, account, session or IP address.';

CREATE INDEX ix_search_clicks_created_at ON search_clicks (created_at);
CREATE INDEX ix_search_clicks_product_id ON search_clicks (product_id);
CREATE INDEX ix_search_clicks_search_event_id ON search_clicks (search_event_id);

COMMIT;

-- Verify (expect: pg_trgm listed; 2 search_tsv columns 'STORED' i.e. 's';
-- both new tables empty)
SELECT extname, extversion FROM pg_extension WHERE extname = 'pg_trgm';
SELECT a.attrelid::regclass AS table_name, a.attname, a.attgenerated
FROM pg_attribute a
JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r'
WHERE a.attname = 'search_tsv' AND NOT a.attisdropped;
SELECT (SELECT count(*) FROM search_events) AS search_events,
       (SELECT count(*) FROM search_clicks) AS search_clicks;
