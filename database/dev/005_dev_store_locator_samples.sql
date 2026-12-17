-- =============================================================================
-- DEV ONLY — do not run in production.
--
-- Sample coordinates and opening hours for the three FICTITIOUS development
-- stores (store codes starting with "DEV-"), so the store locator, distance
-- sorting, "Open now" and the 3D globe can be tried locally.
--
-- These are NOT real Sangeetha Mobiles stores, locations or hours:
--   - Coordinates are the public centre points of each city (the same
--     figures found in any atlas), not the position of any shop.
--   - Hours (10:00-21:00 every day) are a made-up sample. The website labels
--     them "Sample hours" because every DEV- store is marked as sample data.
--
-- Safe to run more than once: it only overwrites these sample values, only
-- on DEV- stores, and never touches inventory.
-- Requires migration 005 (opening_hours). Run as a database owner:
--   psql -U postgres -d sangeetha_dev -f database/dev/005_dev_store_locator_samples.sql
-- =============================================================================

BEGIN;

UPDATE stores AS s
SET latitude      = v.latitude,
    longitude     = v.longitude,
    opening_hours = '{"mon": [["10:00", "21:00"]], "tue": [["10:00", "21:00"]],
                      "wed": [["10:00", "21:00"]], "thu": [["10:00", "21:00"]],
                      "fri": [["10:00", "21:00"]], "sat": [["10:00", "21:00"]],
                      "sun": [["10:00", "21:00"]]}'::jsonb,
    updated_at    = now()
FROM (VALUES
    ('DEV-HYD-001', 17.385000, 78.486700),  -- Hyderabad city centre
    ('DEV-BLR-001', 12.971600, 77.594600),  -- Bengaluru city centre
    ('DEV-CHN-001', 13.082700, 80.270700)   -- Chennai city centre
) AS v (store_code, latitude, longitude)
WHERE s.store_code = v.store_code
  AND s.store_code LIKE 'DEV-%';

COMMIT;

SELECT store_code, city, latitude, longitude, opening_hours IS NOT NULL AS has_hours
FROM stores
ORDER BY id;
