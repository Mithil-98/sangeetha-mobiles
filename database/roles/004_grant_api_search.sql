-- =============================================================================
-- Role 004: Let the API write and read the anonymous search logs
-- Database: sangeetha_dev
-- Requires: roles/001 (the sangeetha_api user) and migrations/004 (search)
--
-- The API gets only what search logging needs:
--   - search_events, search_clicks: SELECT, INSERT (log a search or a click,
--     read them back for "Popular" chips and the dev insights page)
--   - permission to use the counters that number new rows
-- It still can NOT update or delete logs, change the catalogue or stock, or
-- create tables. The new search_tsv columns are covered by the existing
-- SELECT on products and product_variants.
--
-- Run once as the postgres superuser:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 004_grant_api_search.sql
--
-- Safe to run again: granting a permission that is already granted changes
-- nothing.
-- =============================================================================

BEGIN;

GRANT SELECT, INSERT ON search_events, search_clicks TO sangeetha_api;
GRANT USAGE ON SEQUENCE search_events_id_seq, search_clicks_id_seq TO sangeetha_api;

COMMIT;

-- Verify: expect INSERT and SELECT on both search tables.
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'sangeetha_api' AND table_name LIKE 'search_%'
ORDER BY table_name, privilege_type;
