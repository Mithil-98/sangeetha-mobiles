-- =============================================================================
-- Role 001: Create the API's own database user (least privilege)
-- Database: sangeetha_dev
--
-- The FastAPI backend connects as "sangeetha_api" instead of the all-powerful
-- "postgres" superuser. It can only READ the catalogue tables, so even if the
-- API had a bug or were attacked, it could not change or delete data, create
-- tables, or touch other databases. We grant more (e.g. INSERT on orders)
-- only when a feature needs it.
--
-- The password is typed in when you run the script, so it is never saved in
-- this file or in Git. Run as the postgres superuser with psql:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 001_create_api_role.sql
--
-- Run once. Running again fails with "role already exists" (nothing changes).
-- =============================================================================

\prompt 'Choose a password for the sangeetha_api user: ' api_password

BEGIN;

CREATE ROLE sangeetha_api
    LOGIN
    PASSWORD :'api_password'
    NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
    CONNECTION LIMIT 20;

GRANT CONNECT ON DATABASE sangeetha_dev TO sangeetha_api;
GRANT USAGE ON SCHEMA public TO sangeetha_api;

-- Read-only access to the catalogue
GRANT SELECT ON categories, products, product_variants, product_images,
                stores, inventory
    TO sangeetha_api;

COMMIT;

-- Verify: lists exactly what sangeetha_api may do (expect 6 rows, all SELECT)
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'sangeetha_api'
ORDER BY table_name;
