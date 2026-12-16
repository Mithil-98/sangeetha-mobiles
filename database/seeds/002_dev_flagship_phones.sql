-- =============================================================================
-- Seed 002: More flagship phones  (DEVELOPMENT ONLY - never production)
-- Database: sangeetha_dev
-- Requires: migrations/001 and seeds/001 already run
--
-- Adds 7 flagship smartphones from several brands, each with colour and
-- storage variants, a placeholder image row and stock in every DEV store.
--
-- Model names are real phones, but ALL prices, SKUs, colour codes and stock
-- levels are FICTITIOUS sample data, not real Sangeetha Mobiles data and not
-- official manufacturer prices. SKUs start with "DEV-" so they are easy to spot.
--
-- Like seed 001, it is NOT re-runnable on purpose: a second run fails on the
-- UNIQUE constraints and the whole transaction rolls back.
--
--   psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f 002_dev_flagship_phones.sql
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Working tables (TEMP = exist only during this session, then disappear).
-- Defining products, colours and storage/prices separately means every
-- colour x storage combination is generated automatically below.
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE seed_products (slug text, code text, brand text, name text, short_description text) ON COMMIT DROP;
CREATE TEMP TABLE seed_colours  (slug text, colour_name text, colour_hex char(7), colour_code text) ON COMMIT DROP;
CREATE TEMP TABLE seed_storage  (slug text, storage_gb int, mrp numeric(12,2), price numeric(12,2)) ON COMMIT DROP;

INSERT INTO seed_products VALUES
    ('apple-iphone-17-pro',      'IP17P',  'Apple',   'iPhone 17 Pro',      'Sample listing: iPhone 17 Pro.'),
    ('apple-iphone-17-pro-max',  'IP17PM', 'Apple',   'iPhone 17 Pro Max',  'Sample listing: iPhone 17 Pro Max.'),
    ('samsung-galaxy-s25-ultra', 'S25U',   'Samsung', 'Galaxy S25 Ultra',   'Sample listing: Galaxy S25 Ultra.'),
    ('samsung-galaxy-z-fold7',   'ZF7',    'Samsung', 'Galaxy Z Fold7',     'Sample listing: Galaxy Z Fold7.'),
    ('google-pixel-10-pro',      'PX10P',  'Google',  'Pixel 10 Pro',       'Sample listing: Pixel 10 Pro.'),
    ('oneplus-13',               'OP13',   'OnePlus', 'OnePlus 13',         'Sample listing: OnePlus 13.'),
    ('xiaomi-15-ultra',          'XI15U',  'Xiaomi',  'Xiaomi 15 Ultra',    'Sample listing: Xiaomi 15 Ultra.');

INSERT INTO seed_colours VALUES
    ('apple-iphone-17-pro',      'Cosmic Orange',       '#D9733B', 'ORG'),
    ('apple-iphone-17-pro',      'Deep Blue',           '#2E3A55', 'DBL'),
    ('apple-iphone-17-pro',      'Silver',              '#E3E4E6', 'SLV'),
    ('apple-iphone-17-pro-max',  'Cosmic Orange',       '#D9733B', 'ORG'),
    ('apple-iphone-17-pro-max',  'Deep Blue',           '#2E3A55', 'DBL'),
    ('apple-iphone-17-pro-max',  'Silver',              '#E3E4E6', 'SLV'),
    ('samsung-galaxy-s25-ultra', 'Titanium Silverblue', '#9AA9BC', 'SBL'),
    ('samsung-galaxy-s25-ultra', 'Titanium Black',      '#2B2C2E', 'BLK'),
    ('samsung-galaxy-s25-ultra', 'Titanium Gray',       '#8C8D8F', 'GRY'),
    ('samsung-galaxy-z-fold7',   'Blue Shadow',         '#3E4C66', 'BSH'),
    ('samsung-galaxy-z-fold7',   'Silver Shadow',       '#C7C9CC', 'SSH'),
    ('samsung-galaxy-z-fold7',   'Jetblack',            '#1A1A1C', 'JBK'),
    ('google-pixel-10-pro',      'Obsidian',            '#202124', 'OBS'),
    ('google-pixel-10-pro',      'Porcelain',           '#ECE7DF', 'POR'),
    ('google-pixel-10-pro',      'Moonstone',           '#7D8896', 'MST'),
    ('oneplus-13',               'Black Eclipse',       '#1C1D21', 'BEC'),
    ('oneplus-13',               'Arctic Dawn',         '#E9E4DA', 'ADW'),
    ('oneplus-13',               'Midnight Ocean',      '#1F2E4D', 'MOC'),
    ('xiaomi-15-ultra',          'Black',               '#151515', 'BLK'),
    ('xiaomi-15-ultra',          'White',               '#EDEDED', 'WHT'),
    ('xiaomi-15-ultra',          'Silver Chrome',       '#B8BBBF', 'SLC');

-- Sample prices in INR (fictitious). 1 TB is stored as 1024 GB.
INSERT INTO seed_storage VALUES
    ('apple-iphone-17-pro',       256, 134900, 129900),
    ('apple-iphone-17-pro',       512, 154900, 149900),
    ('apple-iphone-17-pro',      1024, 174900, 169900),
    ('apple-iphone-17-pro-max',   256, 149900, 144900),
    ('apple-iphone-17-pro-max',   512, 169900, 164900),
    ('apple-iphone-17-pro-max',  1024, 189900, 184900),
    ('samsung-galaxy-s25-ultra',  256, 134999, 124999),
    ('samsung-galaxy-s25-ultra',  512, 144999, 134999),
    ('samsung-galaxy-s25-ultra', 1024, 164999, 154999),
    ('samsung-galaxy-z-fold7',    256, 174999, 164999),
    ('samsung-galaxy-z-fold7',    512, 186999, 176999),
    ('google-pixel-10-pro',       256, 109999, 104999),
    ('google-pixel-10-pro',       512, 124999, 119999),
    ('oneplus-13',                256,  72999,  69999),
    ('oneplus-13',                512,  79999,  76999),
    ('xiaomi-15-ultra',           512, 109999,  99999);

-- -----------------------------------------------------------------------------
-- Products (all in the existing "smartphones" category)
-- -----------------------------------------------------------------------------
INSERT INTO products (category_id, brand, name, slug, short_description, description)
SELECT c.id, sp.brand, sp.name, sp.slug, sp.short_description,
       'Development sample description for ' || sp.name || '.'
FROM seed_products AS sp
CROSS JOIN categories AS c
WHERE c.slug = 'smartphones'
ORDER BY sp.slug;

-- -----------------------------------------------------------------------------
-- Variants: every colour x storage size of each product.
-- SKU format: DEV-<model>-<storage>-<colour>, e.g. DEV-S25U-512-BLK
-- -----------------------------------------------------------------------------
INSERT INTO product_variants
    (product_id, sku, storage_gb, color_name, color_hex, mrp, price)
SELECT p.id,
       'DEV-' || sp.code || '-'
              || CASE WHEN ss.storage_gb = 1024 THEN '1TB' ELSE ss.storage_gb::text END
              || '-' || sc.colour_code,
       ss.storage_gb, sc.colour_name, sc.colour_hex, ss.mrp, ss.price
FROM seed_products AS sp
JOIN products      AS p  ON p.slug = sp.slug
JOIN seed_colours  AS sc ON sc.slug = sp.slug
JOIN seed_storage  AS ss ON ss.slug = sp.slug
ORDER BY p.id, ss.storage_gb, sc.colour_name;

-- -----------------------------------------------------------------------------
-- One placeholder gallery image per product (example.com is a reserved domain)
-- -----------------------------------------------------------------------------
INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
SELECT p.id,
       'https://cdn.example.com/dev/' || p.slug || '/front.webp',
       p.name || ' front view',
       0,
       true
FROM seed_products AS sp
JOIN products AS p ON p.slug = sp.slug;

-- -----------------------------------------------------------------------------
-- Stock for the new variants in every DEV store (same formula as seed 001)
-- -----------------------------------------------------------------------------
INSERT INTO inventory (variant_id, store_id, quantity_on_hand, quantity_reserved)
SELECT x.variant_id, x.store_id, x.qty, CASE WHEN x.qty >= 5 THEN 1 ELSE 0 END
FROM (
    SELECT v.id AS variant_id,
           s.id AS store_id,
           ((v.id * 7 + s.id * 3) % 15)::integer AS qty
    FROM product_variants AS v
    JOIN products AS p ON p.id = v.product_id
    JOIN seed_products AS sp ON sp.slug = p.slug
    CROSS JOIN stores AS s
    WHERE s.store_code LIKE 'DEV-%'
) AS x;

COMMIT;

-- -----------------------------------------------------------------------------
-- Verification (read-only). Expect after seeds 001 + 002:
--   products 10, product_variants 60, product_images 17, inventory 180
-- -----------------------------------------------------------------------------
SELECT 'products' AS table_name, count(*) AS row_count FROM products
UNION ALL SELECT 'product_variants', count(*) FROM product_variants
UNION ALL SELECT 'product_images',   count(*) FROM product_images
UNION ALL SELECT 'inventory',        count(*) FROM inventory;

SELECT p.brand, p.name, count(v.id) AS variants, min(v.price) AS from_price
FROM products AS p
JOIN product_variants AS v ON v.product_id = p.id
GROUP BY p.id, p.brand, p.name
ORDER BY p.id;
