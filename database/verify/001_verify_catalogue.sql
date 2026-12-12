-- =============================================================================
-- Verification queries for migration 001 + seed 001
-- Database: sangeetha_dev
--
-- Sections 1-9 are READ-ONLY.
-- Section 10 makes a change inside BEGIN ... ROLLBACK, so nothing is kept.
-- Section 11 is commented out: each test is EXPECTED to fail with an error,
-- proving the constraints work. Run them one at a time.
--
--   psql -U <user> -d sangeetha_dev -f 001_verify_catalogue.sql
-- =============================================================================

-- 1. All six tables exist (expect 6 rows)
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('categories', 'products', 'product_variants',
                     'product_images', 'stores', 'inventory')
ORDER BY table_name;

-- 2. Row counts (expect: categories 2, products 3, product_variants 12,
--    product_images 10, stores 3, inventory 36)
SELECT 'categories'       AS table_name, count(*) AS row_count FROM categories
UNION ALL SELECT 'products',         count(*) FROM products
UNION ALL SELECT 'product_variants', count(*) FROM product_variants
UNION ALL SELECT 'product_images',   count(*) FROM product_images
UNION ALL SELECT 'stores',           count(*) FROM stores
UNION ALL SELECT 'inventory',        count(*) FROM inventory;

-- 3. Category tree
SELECT parent.name AS parent_category, child.name AS category
FROM categories AS child
LEFT JOIN categories AS parent ON parent.id = child.parent_id
ORDER BY parent.name NULLS FIRST, child.sort_order;

-- 4. Full catalogue: every variant with its price and total available stock
SELECT c.name                          AS category,
       p.name                          AS product,
       v.sku,
       v.storage_gb,
       v.color_name,
       v.mrp,
       v.price,
       COALESCE(sum(i.quantity_available), 0) AS total_available
FROM product_variants AS v
JOIN products   AS p ON p.id = v.product_id
JOIN categories AS c ON c.id = p.category_id
LEFT JOIN inventory AS i ON i.variant_id = v.id
GROUP BY c.name, p.name, v.sku, v.storage_gb, v.color_name, v.mrp, v.price
ORDER BY p.name, v.storage_gb, v.color_name;

-- 5. Product listing card: price range and option counts per product
SELECT p.name,
       min(v.price)                    AS from_price,
       max(v.price)                    AS to_price,
       count(DISTINCT v.storage_gb)    AS storage_options,
       count(DISTINCT v.color_name)    AS colour_options
FROM products AS p
JOIN product_variants AS v ON v.product_id = p.id
WHERE p.is_active AND v.is_active
GROUP BY p.id, p.name
ORDER BY from_price;

-- 6. Stock of one SKU across stores
SELECT s.store_code, s.city,
       i.quantity_on_hand, i.quantity_reserved, i.quantity_available
FROM inventory AS i
JOIN stores           AS s ON s.id = i.store_id
JOIN product_variants AS v ON v.id = i.variant_id
WHERE v.sku = 'DEV-IP16-128-PNK'
ORDER BY s.store_code;

-- 7. Gallery for iPhone 16 when "Pink" is selected:
--    colour-specific images first, then the shared gallery, each in order.
SELECT pi.color_name, pi.sort_order, pi.is_primary, pi.image_url, pi.alt_text
FROM product_images AS pi
JOIN products AS p ON p.id = pi.product_id
WHERE p.slug = 'apple-iphone-16'
  AND (pi.color_name = 'Pink' OR pi.color_name IS NULL)
ORDER BY (pi.color_name IS NULL), pi.sort_order;

-- 8. Data-quality checks (each should return 0 rows)
-- 8a. Products without any variant
SELECT p.slug AS product_without_variants
FROM products AS p
WHERE NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id);

-- 8b. Products without a primary shared image
SELECT p.slug AS product_without_primary_image
FROM products AS p
WHERE NOT EXISTS (SELECT 1 FROM product_images pi
                  WHERE pi.product_id = p.id
                    AND pi.color_name IS NULL
                    AND pi.is_primary);

-- 8c. Colour images whose colour does not match any variant of the product
SELECT p.slug, pi.color_name AS orphan_image_colour
FROM product_images AS pi
JOIN products AS p ON p.id = pi.product_id
WHERE pi.color_name IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM product_variants v
                  WHERE v.product_id = pi.product_id
                    AND v.color_name = pi.color_name);

-- 9. Schema inspection: constraints and indexes we created
SELECT conrelid::regclass AS table_name,
       conname            AS constraint_name,
       CASE contype WHEN 'p' THEN 'PRIMARY KEY' WHEN 'f' THEN 'FOREIGN KEY'
                    WHEN 'u' THEN 'UNIQUE'      WHEN 'c' THEN 'CHECK'
                    ELSE contype::text END AS constraint_type
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid::regclass::text IN ('categories', 'products', 'product_variants',
                                   'product_images', 'stores', 'inventory')
ORDER BY 1, 3, 2;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('categories', 'products', 'product_variants',
                    'product_images', 'stores', 'inventory')
ORDER BY tablename, indexname;

-- 10. updated_at trigger works (change is rolled back, nothing is kept)
BEGIN;
UPDATE product_variants SET price = price - 100 WHERE sku = 'DEV-IP15-128-BLK';
SELECT sku, price, created_at, updated_at,
       updated_at > created_at AS trigger_worked   -- expect true
FROM product_variants
WHERE sku = 'DEV-IP15-128-BLK';
ROLLBACK;

-- =============================================================================
-- 11. Negative tests - EACH should FAIL. Uncomment and run one at a time.
--     The ROLLBACK afterwards cleans up the aborted transaction.
-- =============================================================================

-- 11a. Duplicate SKU  -> violates uq_product_variants_sku
-- BEGIN;
-- INSERT INTO product_variants (product_id, sku, storage_gb, color_name, mrp, price)
-- SELECT id, 'DEV-IP16-128-BLK', 512, 'Black', 99900, 94900
-- FROM products WHERE slug = 'apple-iphone-16';
-- ROLLBACK;

-- 11b. Lower-case SKU -> violates ck_product_variants_sku_format
-- BEGIN;
-- INSERT INTO product_variants (product_id, sku, storage_gb, color_name, mrp, price)
-- SELECT id, 'dev-ip16-512-blk', 512, 'Black', 99900, 94900
-- FROM products WHERE slug = 'apple-iphone-16';
-- ROLLBACK;

-- 11c. Same storage + colour twice -> violates uq_product_variants_options
-- BEGIN;
-- INSERT INTO product_variants (product_id, sku, storage_gb, color_name, mrp, price)
-- SELECT id, 'DEV-IP16-128-BLK-2', 128, 'Black', 79900, 74900
-- FROM products WHERE slug = 'apple-iphone-16';
-- ROLLBACK;

-- 11d. Price above MRP -> violates ck_product_variants_price
-- BEGIN;
-- UPDATE product_variants SET price = mrp + 1 WHERE sku = 'DEV-IP15-128-BLU';
-- ROLLBACK;

-- 11e. Reserving more than on hand -> violates ck_inventory_reserved_le_on_hand
-- BEGIN;
-- UPDATE inventory SET quantity_reserved = quantity_on_hand + 1
-- WHERE variant_id = (SELECT id FROM product_variants WHERE sku = 'DEV-IP15-128-BLU');
-- ROLLBACK;

-- 11f. Second primary image in the same gallery -> violates uq_product_images_one_primary
-- BEGIN;
-- INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
-- SELECT id, 'https://cdn.example.com/dev/apple-iphone-15/extra.webp',
--        'iPhone 15 extra view', 9, true
-- FROM products WHERE slug = 'apple-iphone-15';
-- ROLLBACK;

-- 11g. Deleting a product that still has variants -> violates fk_product_variants_product
-- BEGIN;
-- DELETE FROM products WHERE slug = 'apple-iphone-15';
-- ROLLBACK;
