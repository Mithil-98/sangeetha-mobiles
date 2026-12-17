-- =============================================================================
-- Role 003: Let the API create accounts and sign customers in and out
-- Database: sangeetha_dev
-- Requires: roles/001 (the sangeetha_api user) and migrations/003 (accounts)
--
-- The API gets only what accounts need:
--   - customers:          SELECT, INSERT (create an account, look it up)
--   - customer_sessions:  SELECT, INSERT, DELETE (sign in, check, sign out)
--   - permission to use the counters that number new rows
-- It still can NOT change or delete accounts, update or delete orders,
-- change the catalogue, or create tables. Orders already allow INSERT, which
-- covers the new customer_id column.
--
-- Run once as the postgres superuser:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 003_grant_api_accounts.sql
--
-- Safe to run again: granting a permission that is already granted changes
-- nothing.
-- =============================================================================

BEGIN;

GRANT SELECT, INSERT ON customers TO sangeetha_api;
GRANT SELECT, INSERT, DELETE ON customer_sessions TO sangeetha_api;

GRANT USAGE ON SEQUENCE customers_id_seq, customer_sessions_id_seq TO sangeetha_api;

COMMIT;

-- Verify: expect the 10 rows from before, plus SELECT and INSERT on
-- customers and DELETE, INSERT and SELECT on customer_sessions (15 rows).
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'sangeetha_api'
ORDER BY table_name, privilege_type;
