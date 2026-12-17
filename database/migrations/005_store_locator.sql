-- =============================================================================
-- Migration 005: Store locator
-- Project : Sangeetha Mobiles portfolio project (DEVELOPMENT)
-- Target  : PostgreSQL 15+ (written for PostgreSQL 19)
-- Database: sangeetha_dev
-- Requires: migration 001 (stores), migration 004 (pg_trgm extension)
--
-- Adds:
--   - stores.opening_hours: weekly hours as JSON, NULL when unknown. When it
--     is NULL the website never shows "Open now".
--   - Indexes for searching stores by city, PIN code and name.
--
-- stores already has latitude / longitude (with range checks), phone and
-- the address columns, so nothing else is added. No generated columns.
--
-- Changes no existing rows. Run once, as a database owner:
--   psql -U postgres -d sangeetha_dev -f database/migrations/005_store_locator.sql
--
-- No new grants are needed: sangeetha_api can already SELECT from stores.
-- Sample coordinates and hours for the DEV stores are NOT set here; see
-- database/dev/005_dev_store_locator_samples.sql (development only).
-- =============================================================================

BEGIN;

-- Weekly opening hours, local time (Asia/Kolkata). One key per weekday,
-- each a list of [opens, closes] pairs; an empty list means closed:
--   {"mon": [["10:00", "21:00"]], ..., "sun": []}
ALTER TABLE stores ADD COLUMN opening_hours jsonb;

ALTER TABLE stores ADD CONSTRAINT ck_stores_opening_hours_object
    CHECK (opening_hours IS NULL OR jsonb_typeof(opening_hours) = 'object');

COMMENT ON COLUMN stores.opening_hours IS
    'Weekly hours, local time (Asia/Kolkata): {"mon": [["10:00","21:00"]], ...}. NULL when unknown.';

-- Store search: by city, by PIN code, and by (part of) the name.
CREATE INDEX ix_stores_city_lower  ON stores (lower(city));
CREATE INDEX ix_stores_postal_code ON stores (postal_code);
CREATE INDEX ix_stores_name_trgm   ON stores USING gin (lower(name) gin_trgm_ops);

COMMIT;

-- Check
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'stores' AND column_name IN ('opening_hours', 'latitude', 'longitude')
ORDER BY column_name;
