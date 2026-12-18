"""
Catalogue foundation (migration 006, seeds 003-005): accessories, specs,
RAM options, compatibility, and how search keeps phones and accessories apart.
Skipped automatically on a database without the new seeds.
"""

import pytest
from sqlalchemy import text

from app.routers.catalogue import get_product, list_products
from tests.test_golden_queries import search, slugs


@pytest.fixture
def seeded(db):
    have = db.execute(text("SELECT count(*) FROM products WHERE slug = 'apple-20w-usb-c-power-adapter'")).scalar()
    if not have:
        pytest.skip("Seeds 003-005 are not loaded in this database")
    return db


def accessory_slugs(db) -> set[str]:
    return set(
        db.execute(
            text(
                """SELECT p.slug FROM products p JOIN categories c ON c.id = p.category_id
                   JOIN categories parent ON parent.id = c.parent_id WHERE parent.slug = 'accessories'"""
            )
        ).scalars()
    )


def test_accessories_category_includes_subcategories(seeded):
    products = list_products(db=seeded, category="accessories")
    assert {p.slug for p in products} == accessory_slugs(seeded)
    assert all(p.parent_category_slug == "accessories" for p in products)
    chargers = list_products(db=seeded, category="chargers")
    assert chargers and all(p.category_slug == "chargers" for p in chargers)


def test_smartphones_listing_has_no_accessories(seeded):
    phones = {p.slug for p in list_products(db=seeded, category="smartphones")}
    assert phones and not phones & accessory_slugs(seeded)


def test_phone_specs_and_ram_are_served(seeded):
    product = get_product(db=seeded, slug="oneplus-nord-4")
    assert product.specs and product.specs.get("chipset")
    assert product.spec_sources
    rams = {v.ram_gb for v in product.variants}
    assert len(rams) > 1  # same storage sold with different RAM


def test_existing_sku_kept(seeded):
    sku = seeded.execute(text("SELECT sku FROM product_variants WHERE sku = 'DEV-IP16P-128-BTI'")).scalar()
    assert sku == "DEV-IP16P-128-BTI"


def test_case_lists_the_phones_it_fits_and_phone_lists_accessories(seeded):
    case = get_product(db=seeded, slug="spigen-ultra-hybrid-case")
    assert {p.slug for p in case.compatible_with} == {"apple-iphone-16", "apple-iphone-17-pro"}
    assert {v.option_label for v in case.variants} == {"iPhone 16", "iPhone 17 Pro"}
    phone = get_product(db=seeded, slug="apple-iphone-16")
    assert "spigen-ultra-hybrid-case" in {p.slug for p in phone.accessories}


def test_brand_search_without_a_product_name_means_phones(seeded):
    found = set(slugs(search(seeded, "cheapest samsung")))
    assert found and not found & accessory_slugs(seeded)


def test_accessory_word_finds_that_category_only(seeded):
    found = set(slugs(search(seeded, "charger")))
    chargers = {p.slug for p in list_products(db=seeded, category="chargers")}
    assert found == chargers
    assert set(slugs(search(seeded, "samsung charger"))) == {"samsung-45w-power-adapter"}


def test_accessory_name_finds_it(seeded):
    assert "apple-airpods-pro-2" in slugs(search(seeded, "airpods"))


def test_phone_named_phone_is_still_found(seeded):
    assert slugs(search(seeded, "nothing phone 3a"))[0] == "nothing-phone-3a"
    assert "cmf-phone-1" in slugs(search(seeded, "cmf phone 1"))


def test_iphone_is_never_fuzzy_matched_to_other_phones(seeded):
    found = slugs(search(seeded, "iphone under 20000"))
    assert "cmf-phone-1" not in found and "nothing-phone-3a" not in found
