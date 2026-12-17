-- =============================================================================
-- Role 002: Let the API save new orders (and nothing more)
-- Database: sangeetha_dev
-- Requires: roles/001 (the sangeetha_api user) and migrations/002 (orders)
--
-- Checkout needs the API to INSERT orders. It gets exactly that:
--   - INSERT and SELECT on orders and order_items
--   - permission to use the counters that number new rows (the sequences
--     behind the identity columns)
-- It still can NOT update or delete orders, change the catalogue, or create
-- tables. Changing an order's status will be a separate, later decision.
--
-- Run once as the postgres superuser:
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 002_grant_api_orders.sql
--
-- Safe to run again: granting a permission that is already granted changes
-- nothing.
-- =============================================================================

BEGIN;

GRANT SELECT, INSERT ON orders, order_items TO sangeetha_api;

-- Identity columns use sequences to produce new ids
GRANT USAGE ON SEQUENCE orders_id_seq, order_items_id_seq TO sangeetha_api;

COMMIT;

-- Verify: expect the 6 catalogue SELECTs plus INSERT and SELECT on the two
-- order tables (10 rows), and no UPDATE or DELETE anywhere.
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'sangeetha_api'
ORDER BY table_name, privilege_type;
