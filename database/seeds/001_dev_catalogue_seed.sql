-- =============================================================================
-- Seed 001: Development catalogue data  (DEVELOPMENT ONLY - never production)
-- Database: sangeetha_dev
-- Requires: migrations/001_create_catalogue_schema.sql
--
-- All stores, addresses, phone numbers, SKUs, prices and stock levels are
-- FICTITIOUS sample data. SKUs and store codes start with "DEV-" so test data
-- is easy to spot. Image URLs use example.com, a domain reserved for examples.
--
-- Rows are linked by slug / sku / store_code lookups instead of hard-coded
-- ids, so the script does not depend on which id numbers PostgreSQL assigns.
--
-- Not re-runnable on purpose: a second run fails on the UNIQUE constraints
-- and the whole transaction rolls back, so data is never duplicated.
--
--   psql -U <user> -d sangeetha_dev -v ON_ERROR_STOP=1 -f 001_dev_catalogue_seed.sql
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Categories: Mobiles > Smartphones
-- -----------------------------------------------------------------------------
INSERT INTO categories (name, slug, description, sort_order)
VALUES ('Mobiles', 'mobiles', 'Mobile phones and related devices.', 1);

INSERT INTO categories (parent_id, name, slug, description, sort_order)
SELECT id, 'Smartphones', 'smartphones', 'Touchscreen smartphones.', 1
FROM categories
WHERE slug = 'mobiles';

-- -----------------------------------------------------------------------------
-- Products
-- -----------------------------------------------------------------------------
INSERT INTO products (category_id, brand, name, slug, short_description, description)
SELECT c.id, v.brand, v.name, v.slug, v.short_description, v.description
FROM categories AS c
CROSS JOIN (VALUES
    ('Apple', 'iPhone 16',     'apple-iphone-16',
     'Sample listing: iPhone 16.',
     'Development sample description for iPhone 16.'),
    ('Apple', 'iPhone 16 Pro', 'apple-iphone-16-pro',
     'Sample listing: iPhone 16 Pro.',
     'Development sample description for iPhone 16 Pro.'),
    ('Apple', 'iPhone 15',     'apple-iphone-15',
     'Sample listing: iPhone 15.',
     'Development sample description for iPhone 15.')
) AS v (brand, name, slug, short_description, description)
WHERE c.slug = 'smartphones';

-- -----------------------------------------------------------------------------
-- Product variants (storage x colour). Prices are SAMPLE values in INR.
-- -----------------------------------------------------------------------------
INSERT INTO product_variants
    (product_id, sku, storage_gb, color_name, color_hex, mrp, price)
SELECT p.id, v.sku, v.storage_gb, v.color_name, v.color_hex, v.mrp, v.price
FROM (VALUES
    -- iPhone 16: 2 storage x 3 colours
    ('apple-iphone-16',     'DEV-IP16-128-BLK',    128, 'Black',           '#1C1C1E',  79900.00,  74900.00),
    ('apple-iphone-16',     'DEV-IP16-128-WHT',    128, 'White',           '#F5F5F0',  79900.00,  74900.00),
    ('apple-iphone-16',     'DEV-IP16-128-PNK',    128, 'Pink',            '#F2C6D2',  79900.00,  74900.00),
    ('apple-iphone-16',     'DEV-IP16-256-BLK',    256, 'Black',           '#1C1C1E',  89900.00,  84900.00),
    ('apple-iphone-16',     'DEV-IP16-256-WHT',    256, 'White',           '#F5F5F0',  89900.00,  84900.00),
    ('apple-iphone-16',     'DEV-IP16-256-PNK',    256, 'Pink',            '#F2C6D2',  89900.00,  84900.00),
    -- iPhone 16 Pro: 2 storage x 2 colours
    ('apple-iphone-16-pro', 'DEV-IP16P-128-BTI',   128, 'Black Titanium',  '#3C3C3D', 119900.00, 112900.00),
    ('apple-iphone-16-pro', 'DEV-IP16P-128-DTI',   128, 'Desert Titanium', '#BFA48F', 119900.00, 112900.00),
    ('apple-iphone-16-pro', 'DEV-IP16P-256-BTI',   256, 'Black Titanium',  '#3C3C3D', 129900.00, 122900.00),
    ('apple-iphone-16-pro', 'DEV-IP16P-256-DTI',   256, 'Desert Titanium', '#BFA48F', 129900.00, 122900.00),
    -- iPhone 15: 1 storage x 2 colours
    ('apple-iphone-15',     'DEV-IP15-128-BLK',    128, 'Black',           '#2E2E30',  69900.00,  59900.00),
    ('apple-iphone-15',     'DEV-IP15-128-BLU',    128, 'Blue',            '#D5DDDF',  69900.00,  59900.00)
) AS v (product_slug, sku, storage_gb, color_name, color_hex, mrp, price)
JOIN products AS p ON p.slug = v.product_slug;

-- -----------------------------------------------------------------------------
-- Product images
--   color_name NULL  -> shared gallery for every colour
--   color_name set   -> colour-specific image
-- -----------------------------------------------------------------------------
INSERT INTO product_images
    (product_id, color_name, image_url, alt_text, sort_order, is_primary)
SELECT p.id, v.color_name, v.image_url, v.alt_text, v.sort_order, v.is_primary
FROM (VALUES
    -- iPhone 16: shared gallery
    ('apple-iphone-16', NULL,   'https://cdn.example.com/dev/apple-iphone-16/front.webp',  'iPhone 16 front view',  0, true),
    ('apple-iphone-16', NULL,   'https://cdn.example.com/dev/apple-iphone-16/back.webp',   'iPhone 16 back view',   1, false),
    ('apple-iphone-16', NULL,   'https://cdn.example.com/dev/apple-iphone-16/side.webp',   'iPhone 16 side view',   2, false),
    -- iPhone 16: colour-specific hero images
    ('apple-iphone-16', 'Black', 'https://cdn.example.com/dev/apple-iphone-16/black.webp', 'iPhone 16 in Black',    0, true),
    ('apple-iphone-16', 'White', 'https://cdn.example.com/dev/apple-iphone-16/white.webp', 'iPhone 16 in White',    0, true),
    ('apple-iphone-16', 'Pink',  'https://cdn.example.com/dev/apple-iphone-16/pink.webp',  'iPhone 16 in Pink',     0, true),
    -- iPhone 16 Pro: shared gallery
    ('apple-iphone-16-pro', NULL, 'https://cdn.example.com/dev/apple-iphone-16-pro/front.webp', 'iPhone 16 Pro front view', 0, true),
    ('apple-iphone-16-pro', NULL, 'https://cdn.example.com/dev/apple-iphone-16-pro/back.webp',  'iPhone 16 Pro back view',  1, false),
    -- iPhone 15: shared gallery
    ('apple-iphone-15', NULL,   'https://cdn.example.com/dev/apple-iphone-15/front.webp',  'iPhone 15 front view',  0, true),
    ('apple-iphone-15', NULL,   'https://cdn.example.com/dev/apple-iphone-15/back.webp',   'iPhone 15 back view',   1, false)
) AS v (product_slug, color_name, image_url, alt_text, sort_order, is_primary)
JOIN products AS p ON p.slug = v.product_slug;

-- -----------------------------------------------------------------------------
-- Stores (fictitious names, addresses and phone numbers)
-- -----------------------------------------------------------------------------
INSERT INTO stores
    (store_code, name, address_line1, address_line2, city, state, postal_code, phone)
VALUES
    ('DEV-HYD-001', 'Dev Test Store - Sample Nagar', '12 Example Road',   'Ground Floor', 'Hyderabad', 'Telangana',  '500001', '+91 00000 00001'),
    ('DEV-BLR-001', 'Dev Test Store - Demo Layout',  '34 Placeholder St', NULL,           'Bengaluru', 'Karnataka',  '560001', '+91 00000 00002'),
    ('DEV-CHN-001', 'Dev Test Store - Mock Street',  '56 Fictional Ave',  NULL,           'Chennai',   'Tamil Nadu', '600001', '+91 00000 00003');

-- -----------------------------------------------------------------------------
-- Inventory: one row for every DEV variant in every DEV store.
-- Quantities come from a simple deterministic formula (0-14) so we get a
-- mix of in-stock and out-of-stock rows. 1 unit is "reserved" where we have
-- 5 or more, to exercise quantity_available.
-- -----------------------------------------------------------------------------
INSERT INTO inventory (variant_id, store_id, quantity_on_hand, quantity_reserved)
SELECT x.variant_id,
       x.store_id,
       x.qty,
       CASE WHEN x.qty >= 5 THEN 1 ELSE 0 END
FROM (
    SELECT v.id AS variant_id,
           s.id AS store_id,
           ((v.id * 7 + s.id * 3) % 15)::integer AS qty
    FROM product_variants AS v
    CROSS JOIN stores AS s
    WHERE v.sku LIKE 'DEV-%'
      AND s.store_code LIKE 'DEV-%'
) AS x;

COMMIT;
