"""
Searches typed or spoken in Hindi, Hinglish, Telugu and Romanized Telugu.

Each one must find exactly what the same search in English finds, and that
must agree with the database (brand, colour, storage, price), so a mapped
word can never quietly turn a good search into the wrong results or none.
Expected answers come from the data, never from prices or stock typed here.
Every test runs in a transaction that is rolled back (see conftest.py).
"""

import pytest

from app.query_normalizer import normalize_query
from tests.test_golden_queries import catalogue_rows, products_where, search, slugs


@pytest.fixture
def rows(db):
    found = catalogue_rows(db)
    if not found:
        pytest.skip("The development catalogue is empty")
    return found


def is_black(colour: str | None) -> bool:
    return "black" in (colour or "").replace(" ", "")


# (English, [Hindi script, Hinglish, Telugu script, Romanized Telugu])
SAME_AS_ENGLISH = [
    (
        "cheapest samsung",
        ["सस्ता सैमसंग फोन चाहिए", "sasta samsung dikhao", "తక్కువ ధర సామ్‌సంగ్ ఫోన్ కావాలి", "takkuva dhara samsung kavali"],
    ),
    (
        "most expensive iphone",
        ["सबसे महंगा आईफ़ोन", "sabse mehenga iphone", "ఎక్కువ ధర ఐఫోన్", "ekkuva dhara iphone"],
    ),
    (
        "black iphone",
        ["काला आईफोन दिखाओ", "kala iphone chahiye", "నలుపు ఐఫోన్ చూపించు", "nalupu iphone kavali"],
    ),
    (
        "pink iphone 128 gb",
        ["गुलाबी आईफोन 128 जीबी", "gulabi iphone 128 gb", "గులాబీ ఐఫోన్ 128 జీబీ", "gulabi iphone 128 gb kavali"],
    ),
    (
        "phones under 80 thousand",
        ["अस्सी हज़ार के अंदर फोन", "80 hazaar ke andar phone", "ఎనభై వేలలోపు ఫోన్", "80 vela lopu phone"],
    ),
    (
        "white iphone",
        ["सफ़ेद आईफोन", "safed iphone", "తెలుపు ఐఫోన్", "telupu iphone"],
    ),
]
CASES = [(english, typed) for english, typings in SAME_AS_ENGLISH for typed in typings]


@pytest.mark.parametrize(("english", "typed"), CASES)
def test_same_results_as_english(db, rows, english, typed):
    expected = search(db, english)
    result = search(db, typed)
    if not expected.products:
        pytest.skip(f"“{english}” finds nothing in this database")
    assert slugs(result) == slugs(expected)  # same phones, same order
    # The page says how the search was read (the "Read as …" line).
    assert result.normalized_query
    assert result.query == typed  # what was said or typed is kept as it was


def test_cheapest_samsung_in_every_language(db, rows):
    for typed in SAME_AS_ENGLISH[0][1]:
        result = search(db, typed)
        assert {p.brand for p in result.products} == {"Samsung"}
        lowest = [min(v.price for v in p.variants) for p in result.products]
        assert lowest == sorted(lowest), typed


def test_black_iphone_matches_the_catalogue(db, rows):
    expected = products_where(rows, lambda r: r.brand == "Apple" and is_black(r.colour))
    if not expected:
        pytest.skip("No black iPhone in this database")
    for typed in SAME_AS_ENGLISH[2][1]:
        assert set(slugs(search(db, typed))) == expected, typed


def test_pink_128_matches_the_catalogue(db, rows):
    expected = products_where(rows, lambda r: r.brand == "Apple" and r.colour == "pink" and r.storage_gb == 128)
    if not expected:
        pytest.skip("No pink 128 GB iPhone in this database")
    for typed in SAME_AS_ENGLISH[3][1]:
        assert set(slugs(search(db, typed))) == expected, typed


def test_budget_matches_the_catalogue(db, rows):
    expected = products_where(rows, lambda r: r.price <= 80000)
    if not expected:
        pytest.skip("No phone under 80 thousand in this database")
    for typed in SAME_AS_ENGLISH[4][1]:
        result = search(db, typed)
        assert set(slugs(result)) == expected, typed
        for product in result.products:
            assert min(v.price for v in product.variants) <= 80000


def test_most_expensive_iphone_first(db, rows):
    apple = [r for r in rows if r.brand == "Apple"]
    if not apple:
        pytest.skip("No iPhones in this database")
    for typed in SAME_AS_ENGLISH[1][1]:
        result = search(db, typed)
        assert {p.brand for p in result.products} == {"Apple"}
        top = [max(v.price for v in p.variants) for p in result.products]
        assert top == sorted(top, reverse=True), typed
        assert top[0] == max(r.price for r in apple)


def test_unknown_script_word_is_left_out_not_zero_results(db, rows):
    result = search(db, "నా సామ్‌సంగ్ ఫోన్")  # "నా" (my) isn't in the word lists
    assert result.products
    assert {p.brand for p in result.products} == {"Samsung"}
    assert result.normalized_query == "samsung phone"


def test_strict_mode_reads_script_as_typed(db, rows):
    result = search(db, "सस्ता सैमसंग", mode="strict")
    assert result.normalized_query is None


# ---------------------------------------------------------------------------
# The normaliser on its own (no database)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("typed", "read_as"),
    [
        # Nukta and zero-width joiners don't matter
        ("फ़ोन", "phone"),
        ("फोन", "phone"),
        ("సామ్\u200cసంగ్", "samsung"),
        ("సామ్సంగ్", "samsung"),
        # Numbers in words and in Indian digits
        ("दो लाख के अंदर", "under 2 lakh"),
        ("dedh lakh ke andar", "under 1.5 lakh"),
        ("५० हज़ार के अंदर", "under 50 thousand"),
        ("30 thousand kante takkuva", "under 30 thousand"),
        # "एक" alone is just "a"
        ("एक अच्छा फोन", "phone"),
        # "nalla" is Tamil "good" before camera, Telugu "black" elsewhere
        ("nalla camera", "camera"),
        ("nalla iphone", "black iphone"),
        ("manchi battery phone", "battery phone"),
        ("accha phone", "phone"),
        # Spoken model numbers and storage
        ("eye phone sixteen two fifty six", "iphone 16 256 gb"),
        ("iphone seventeen pro max five twelve", "iphone 17 pro max 512 gb"),
        ("one tb iphone", "1 tb iphone"),
        ("one terabyte", "1 tb"),
        ("ip 16", "iphone 16"),
    ],
)
def test_normaliser(typed, read_as):
    assert normalize_query(typed).text == read_as


def test_sku_is_never_rewritten():
    assert normalize_query("DEV-IP16-128-PNK").text == "DEV-IP16-128-PNK"


def test_only_filler_keeps_what_was_said():
    # Nothing meaningful left: search what was said rather than nothing.
    assert normalize_query("కావాలి").text == "కావాలి"
