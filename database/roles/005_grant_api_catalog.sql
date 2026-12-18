-- =============================================================================
-- Grants for migration 006: let the API role read accessory compatibility.
-- The new columns on products / product_variants are covered by the existing
-- SELECT grants on those tables. Safe to run more than once.
--
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/roles/005_grant_api_catalog.sql
-- =============================================================================

BEGIN;

GRANT SELECT ON product_compatibility TO sangeetha_api;

COMMIT;

SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'sangeetha_api' AND table_name = 'product_compatibility';
