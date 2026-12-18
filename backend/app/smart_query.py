"""
Smart search: understands everyday searches such as "Samsung under ₹1,30,000",
"256GB iPhone in stock" or "cheapest black phone".

It only understands what the catalogue really records: brand, price,
storage, colour and stock. Words about things the catalogue doesn't record
(camera, battery, screen...) are noted, so search can say honestly that it
can't rank phones by them, instead of pretending to.

This module only reads text. It never touches the database, so it is easy
to test on its own.
"""

import re
from dataclasses import dataclass, field

from app import pricing_samples
from app.search import compact, normalise, words

# ---------------------------------------------------------------------------
# Amounts of money: "₹40,000", "rs 40000", "40k", "1.3 lakh", "1,30,000"
# ---------------------------------------------------------------------------

_NUM = r"\d+(?:,\d+)*(?:\.\d+)?"
_CURRENCY = r"(?:₹|rs\.?|inr|rupees)"
_UNIT = r"(?:k|thousand|lakhs?|lacs?|l)"
# The thousands after a lakh, as speech services write them: "1 lakh 30
# thousand", "1 lakh 30k", "1 lakh 30,000". A small bare number after a lakh
# ("1 lakh 13") isn't taken, as it is more likely a model number.
_EXTRA = r"(?:\d{1,3}(?:,\d{3})+|\d{4,}|\d+(?:\.\d+)?\s*(?:k|thousand)\b)"
_AMOUNT = (
    rf"(?:{_CURRENCY}\s*)?{_NUM}(?:\s*{_UNIT}\b(?:\s*(?:and\s+)?{_EXTRA})?)?"
    r"(?:\s*(?:rupees|rs\b\.?|/-))?"
)
_AMOUNT_PARTS = re.compile(
    rf"\s*(?P<currency>{_CURRENCY})?\s*(?P<number>{_NUM})\s*(?P<unit>{_UNIT})?"
    rf"(?:\s*(?:and\s+)?(?P<extra>\d[\d,]*(?:\.\d+)?)\s*(?P<extra_unit>k|thousand)?)?"
    r"\s*(?P<rupees>rupees|rs\.?|/-)?\s*",
    re.IGNORECASE,
)
_MULTIPLIER = {"k": 1_000, "thousand": 1_000}  # everything else is a lakh

# A plain number under this, with no ₹ or unit, is taken as still being
# typed ("under 4" on the way to "under 40000"), not as a price.
_SMALLEST_PRICE = 1_000


def parse_amount(text: str) -> tuple[int, bool] | None:
    """
    The rupee value of an amount, and whether it was clearly money (had ₹,
    "rs", "k", "lakh"...). None if it isn't an amount.
    """
    match = _AMOUNT_PARTS.fullmatch(text)
    if not match:
        return None
    number = float(match["number"].replace(",", ""))
    unit = (match["unit"] or "").lower()
    if match["extra"] and not unit:
        return None  # two numbers with no unit between them isn't one amount
    if unit:
        number *= _MULTIPLIER.get(unit, 100_000)
    if match["extra"]:
        extra = float(match["extra"].replace(",", ""))
        number += extra * (1_000 if match["extra_unit"] else 1)
    marked = bool(match["currency"] or unit or match["rupees"])
    return round(number), marked


def format_inr(amount: int) -> str:
    """Indian digit grouping: 130000 -> "₹1,30,000"."""
    digits = str(amount)
    if len(digits) <= 3:
        return f"₹{digits}"
    head, tail = digits[:-3], digits[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    groups.insert(0, head)
    return f"₹{','.join(groups)},{tail}"


# ---------------------------------------------------------------------------
# Phrases
# ---------------------------------------------------------------------------

_FLAGS = re.IGNORECASE
_AFTER = r"(?![\w])"  # the amount ends here, not in the middle of a word

_STORAGE = re.compile(
    r"(?<![\w.])(?P<size>\d+)\s*(?P<unit>gb|tb)\b(?P<ram>\s*(?:of\s+)?ram\b)?"
    r"(?:\s+(?:storage|rom|memory|internal))?",
    _FLAGS,
)
_RANGE = re.compile(
    rf"(?P<keyword>\bbetween\s+|\bfrom\s+)?(?<![\w.])(?P<low>{_AMOUNT})\s*(?:-|–|—|\bto\b|\band\b)\s*"
    rf"(?P<high>{_AMOUNT}){_AFTER}",
    _FLAGS,
)
_AT_MOST = re.compile(
    r"(?:\b(?:under|below|less\s+than|lesser\s+than|cheaper\s+than|lower\s+than|within|up\s*to|"
    r"max(?:imum)?|not\s+more\s+than|no\s+more\s+than|in\s+budget\s+of|budget\s+of|budget|"
    rf"for\s+less\s+than)|<=?)\s*(?P<amount>{_AMOUNT}){_AFTER}",
    _FLAGS,
)
_AT_LEAST = re.compile(
    r"(?:\b(?:above|over|more\s+than|greater\s+than|higher\s+than|costlier\s+than|from|"
    rf"starting\s+(?:at|from)|starting|min(?:imum)?|at\s*least)|>=?)\s*(?P<amount>{_AMOUNT}){_AFTER}",
    _FLAGS,
)
_AROUND = re.compile(
    rf"\b(?:around|about|approx(?:imately)?|roughly|near)\s*(?P<amount>{_AMOUNT}){_AFTER}", _FLAGS
)
_PLAIN_AMOUNT = re.compile(rf"(?<![\w.])(?P<amount>{_AMOUNT}){_AFTER}", _FLAGS)

_IN_STOCK = re.compile(
    r"\b(?:in[\s-]*stock|available\s+now|available|ready\s+stock|availability)\b", _FLAGS
)
_CHEAPEST_FIRST = re.compile(
    r"\b(?:cheapest|cheaper|cheap|lowest[\s-]+price[sd]?|low[\s-]+price[sd]?|least\s+expensive|"
    r"budget|affordable|inexpensive|value\s+for\s+money)\b",
    _FLAGS,
)
_PRICIEST_FIRST = re.compile(
    r"\b(?:most\s+expensive|costliest|priciest|highest[\s-]+price[sd]?|expensive|high[\s-]+end|top[\s-]+end)\b",
    _FLAGS,
)

# Things people ask for that the catalogue doesn't record yet.
# "ranking": what people want phones ranked by. "details": plain facts.
_MISSING = [
    ("camera", "ranking", r"cameras?|photography|photos?|pictures?|selfies?|zoom|megapixels?|\d+\s*mp|"
                          r"videos?|vlogging|portraits?"),
    ("battery", "ranking", r"battery\s+life|battery|batteries|backup|\d+\s*mah|mah|fast\s+charging|"
                           r"charging"),
    ("display", "ranking", r"display|screens?|amoled|oled|refresh\s+rate|\d+\s*hz"),
    ("performance", "ranking", r"gaming|gamers?|games?|performance|processors?|chipsets?|chips?|"
                               r"snapdragon|fastest|speed"),
    ("RAM", "details", r"ram"),
    ("5G", "details", r"5g"),
    ("water resistance", "details", r"water\s*proof|water[\s-]+resistan(?:t|ce)|ip6[78]"),
    ("nearest store", "location", r"near\s+me|nearby|nearest(?:\s+stores?)?|closest(?:\s+stores?)?|around\s+me"),
]
_MISSING_PATTERNS = [(name, kind, re.compile(rf"\b(?:{pattern})\b", _FLAGS)) for name, kind, pattern in _MISSING]

# "phones" and the like just mean "show me phones".
_CATEGORY_WORDS = {
    "phone", "phones", "mobile", "mobiles", "smartphone", "smartphones", "handset", "handsets",
    "cellphone", "cellphones", "device", "devices",
}
# Accessory words pick an accessory category (seed 005). Checked before
# product-name words, so "case" means cases even though a case is named
# "Ultra Hybrid Case".
_ACCESSORY_CATEGORIES = ("chargers", "audio", "cases", "screen-protectors", "power-banks", "cables")
_ACCESSORY_WORDS = {
    "charger": ("chargers",), "chargers": ("chargers",), "adapter": ("chargers",), "adapters": ("chargers",),
    "adaptor": ("chargers",), "adaptors": ("chargers",),
    "earbuds": ("audio",), "earbud": ("audio",), "earphones": ("audio",), "earphone": ("audio",),
    "headphones": ("audio",), "tws": ("audio",),
    "case": ("cases",), "cases": ("cases",), "cover": ("cases",), "covers": ("cases",),
    "protector": ("screen-protectors",), "protectors": ("screen-protectors",), "tempered": ("screen-protectors",),
    "screenguard": ("screen-protectors",), "guard": ("screen-protectors",),
    "powerbank": ("power-banks",), "powerbanks": ("power-banks",), "bank": ("power-banks",),
    "cable": ("cables",), "cables": ("cables",), "wire": ("cables",),
    "accessory": _ACCESSORY_CATEGORIES, "accessories": _ACCESSORY_CATEGORIES,
}
# Words that carry no meaning for search on their own.
_FILLER_WORDS = {
    "a", "an", "the", "and", "or", "with", "for", "of", "in", "on", "at", "to", "by", "is", "are",
    "me", "my", "i", "im", "want", "need", "looking", "look", "find", "show", "give", "get", "buy",
    "best", "good", "great", "top", "nice", "new", "latest", "some", "any", "all", "something",
    "option", "options", "model", "models", "price", "prices", "priced", "rupees", "rs", "inr",
    "under", "below", "above", "over", "between", "around", "about", "than", "less", "more",
    "upto", "up", "within", "from", "colour", "color", "coloured", "colored", "storage", "gb", "tb",
    "which", "what", "that", "please", "range", "budget", "one", "ones",
    "near", "store", "stores", "branch", "branches", "showroom", "showrooms", "shop", "shops",
    "outlet", "outlets",
}
_COLOUR_SYNONYMS = {"grey": "gray", "golden": "gold"}
# Other names people use for a city (only used when there's a store there).
_CITY_SYNONYMS = {
    "bangalore": "bengaluru", "bengalooru": "bengaluru", "blr": "bengaluru",
    "madras": "chennai", "hyd": "hyderabad", "secunderabad": "hyderabad",
    "bombay": "mumbai", "calcutta": "kolkata", "gurgaon": "gurugram", "mysore": "mysuru",
}


@dataclass(frozen=True)
class StoreRef:
    """A store search can be narrowed to: its id, city and area name."""

    id: int
    city: str
    area: str | None = None


# ---------------------------------------------------------------------------
# The result
# ---------------------------------------------------------------------------


@dataclass
class Understood:
    """One thing smart search took from the query, e.g. "Under ₹1,30,000"."""

    kind: str  # brand, price, storage, colour, stock, store or sort
    label: str
    start: int  # where it was in the query, so it can be taken out again
    end: int


@dataclass
class SmartQuery:
    text: str  # the words left over, to match against product names
    understood: list[Understood] = field(default_factory=list)
    brands: set[str] = field(default_factory=set)
    colours: set[str] = field(default_factory=set)  # catalogue colour names
    storage_gb: set[int] = field(default_factory=set)
    min_price: int | None = None
    max_price: int | None = None
    in_stock: bool = False
    store_ids: set[int] = field(default_factory=set)  # in stock at any of these
    # Category slugs the search is limited to ("smartphones", "chargers"...).
    # A query with no product name in it means phones, so accessories only
    # appear when they are named or asked for ("charger", "case").
    categories: set[str] = field(default_factory=set)
    sort: str | None = None  # "price-asc" or "price-desc"
    missing: list[tuple[str, str]] = field(default_factory=list)  # (feature, kind)
    # A price still being typed ("under 4"): left out until it's finished.
    incomplete: bool = False
    # Said "phones", "mobiles"...: with nothing else, that means every phone.
    asked_for_phones: bool = False
    # How max_price is meant: the price, the sample EMI per month
    # ("monthly") or the price after the sample exchange ("exchange").
    price_basis: str = "price"

    @property
    def is_smart(self) -> bool:
        """
        True if the query asked for more than a name. A brand alone isn't
        enough: "samsung" keeps working as plain search, with brand
        suggestions.
        """
        return (
            bool(self.missing)
            or self.incomplete
            or any(item.kind != "brand" for item in self.understood)
        )

    @property
    def is_empty(self) -> bool:
        """Nothing usable at all, e.g. just "the" or "show me"."""
        return not (self.text or self.understood or self.missing or self.incomplete or self.asked_for_phones)

    def accepts(self, variant, *, ignore_price: bool = False) -> bool:
        """Whether one variant (colour + storage) matches what was asked."""
        price = float(variant.price)
        if not ignore_price:
            if self.max_price is not None and effective_price(variant, self.price_basis) > self.max_price:
                return False
            if self.min_price is not None and price < self.min_price:
                return False
        if self.storage_gb and variant.storage_gb not in self.storage_gb:
            return False
        if self.colours and variant.color_name not in self.colours:
            return False
        if self.in_stock and not variant.available > 0:
            return False
        if self.store_ids and not self.store_ids.intersection(variant.in_stock_at):
            return False
        if self.categories and _category_of(variant) not in self.categories:
            return False
        return True

    @property
    def note(self) -> str | None:
        """What search can't do yet, said plainly."""
        if not self.missing:
            return None
        ranking = [name for name, kind in self.missing if kind == "ranking"]
        details = [name for name, kind in self.missing if kind == "details"]
        location = any(kind == "location" for _name, kind in self.missing)
        sentences = []
        if location:
            sentences.append("Finding your nearest store isn't available yet. Add a city to your search instead.")
        if ranking:
            sentences.append(f"{_capitalise(_join(ranking))} ranking isn't available yet.")
        if details:
            sentences.append(f"{_capitalise(_join(details))} details aren't available yet.")
        if ranking or details:
            sentences.append("Showing phones that match the rest of your search.")
        return " ".join(sentences)


# Small words left dangling when a part is taken out ("samsung in" for
# "samsung in pink" without "pink").
_CONNECTORS = {"in", "with", "at", "of", "and", "for", "from"}


def effective_price(variant, basis: str) -> float:
    """A variant's price as a budget compares it: plain, sample EMI per month, or after sample exchange."""
    price = float(variant.price)
    if basis == "monthly":
        return float(pricing_samples.monthly_price(price))
    if basis == "exchange":
        # Only if already loaded (no extra query per variant); search lists phones.
        product = getattr(variant, "__dict__", {}).get("product")
        category = getattr(getattr(product, "category", None), "slug", None) or "smartphones"
        return float(pricing_samples.price_after_exchange(price, category))
    return price


def without(query: str, item: Understood) -> str:
    """The query with one understood part taken out, to undo it."""
    before = query[: item.start].split()
    after = query[item.end :].split()
    if before and before[-1].lower() in _CONNECTORS:
        before.pop()
    if after and after[0].lower() == "and":
        after.pop(0)
    left = before + after
    while left and left[0].lower() in _CONNECTORS:
        left.pop(0)
    while left and left[-1].lower() in _CONNECTORS:
        left.pop()
    return " ".join(left)


def _join(names: list[str]) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def _capitalise(text: str) -> str:
    return text[:1].upper() + text[1:]


def _storage_label(size_gb: int) -> str:
    return f"{size_gb // 1024} TB" if size_gb >= 1024 and size_gb % 1024 == 0 else f"{size_gb} GB"


# ---------------------------------------------------------------------------
# Reading the query
# ---------------------------------------------------------------------------


class _Reader:
    """Takes recognised phrases out of the query one kind at a time."""

    def __init__(self, query: str) -> None:
        self.query = query
        self.work = query  # matched parts are blanked out here as they are used
        self.result = SmartQuery(text="")

    def take(self, start: int, end: int) -> None:
        self.work = self.work[:start] + " " * (end - start) + self.work[end:]

    def add(self, kind: str, label: str, start: int, end: int) -> None:
        self.result.understood.append(Understood(kind, label, start, end))
        self.take(start, end)

    def at_most(self, amount: int) -> None:
        current = self.result.max_price
        self.result.max_price = amount if current is None else min(current, amount)

    def at_least(self, amount: int) -> None:
        current = self.result.min_price
        self.result.min_price = amount if current is None else max(current, amount)


def _price(text: str, *, keyword: bool) -> int | None:
    """A price, if the text is clearly one. Small bare numbers aren't."""
    parsed = parse_amount(text)
    if parsed is None:
        return None
    amount, marked = parsed
    if not marked and (not keyword or amount < _SMALLEST_PRICE):
        return None
    return amount if amount > 0 else None


def parse_query(
    query: str,
    *,
    brands: list[str],
    colours: list[str],
    product_words: set[str],
    stores: list[StoreRef] | tuple[StoreRef, ...] = (),
    accessory_words: set[str] | frozenset[str] = frozenset(),
) -> SmartQuery:
    """
    Reads a search. `brands` and `colours` are the names on sale today;
    `product_words` are the words of every product and brand name, which
    are never mistaken for anything else ("Max" in "Pro Max" is a name,
    not a price limit). `accessory_words` are words found only in accessory
    names and brands ("airpods", "spigen"): typing one means accessories.
    """
    reader = _Reader(query)
    result = reader.result

    # Storage first, so "Pro Max 256GB" isn't read as "at most 256".
    for match in _STORAGE.finditer(reader.work):
        if match["ram"]:
            result.missing.append(("RAM", "details"))
            reader.take(*match.span())
            continue
        size = int(match["size"]) * (1024 if match["unit"].lower() == "tb" else 1)
        if size > 0:
            result.storage_gb.add(size)
            reader.add("storage", _storage_label(size), *match.span())

    # Prices: ranges, then limits, then a lone "₹80,000" (a budget).
    for match in _RANGE.finditer(reader.work):
        has_keyword = bool(match["keyword"])
        low = _price(match["low"], keyword=has_keyword)
        high = _price(match["high"], keyword=has_keyword)
        # "15 to 16" isn't a price range; "70k to 1 lakh" is.
        if low is None or high is None:
            continue
        low, high = sorted((low, high))
        reader.at_least(low)
        reader.at_most(high)
        reader.add("price", f"{format_inr(low)} – {format_inr(high)}", *match.span())

    for pattern, kind in ((_AT_MOST, "max"), (_AT_LEAST, "min"), (_AROUND, "around")):
        for match in pattern.finditer(reader.work):
            amount = _price(match["amount"], keyword=True)
            if amount is None:
                # "under 4", still being typed: drop it quietly for now.
                result.incomplete = True
                reader.take(*match.span())
                continue
            if kind == "max":
                reader.at_most(amount)
                label = f"Under {format_inr(amount)}"
            elif kind == "min":
                reader.at_least(amount)
                label = f"Over {format_inr(amount)}"
            else:
                low, high = round(amount * 0.9), round(amount * 1.1)
                reader.at_least(low)
                reader.at_most(high)
                label = f"Around {format_inr(amount)}"
            reader.add("price", label, *match.span())

    for match in _PLAIN_AMOUNT.finditer(reader.work):
        amount = _price(match["amount"], keyword=False)
        if amount is not None:
            reader.at_most(amount)
            reader.add("price", f"Under {format_inr(amount)}", *match.span())

    for match in _IN_STOCK.finditer(reader.work):
        if not result.in_stock:
            result.in_stock = True
            reader.add("stock", "In stock", *match.span())
        else:
            reader.take(*match.span())

    for pattern, sort, label in (
        (_CHEAPEST_FIRST, "price-asc", "Lowest price first"),
        (_PRICIEST_FIRST, "price-desc", "Highest price first"),
    ):
        for match in pattern.finditer(reader.work):
            if result.sort is None:
                result.sort = sort
                reader.add("sort", label, *match.span())
            else:
                reader.take(*match.span())

    for name, kind, pattern in _MISSING_PATTERNS:
        for match in pattern.finditer(reader.work):
            if (name, kind) not in result.missing:
                result.missing.append((name, kind))
            reader.take(*match.span())

    # Stores: "in Hyderabad", "Bangalore store", "at Sample Nagar".
    for phrase, store_ids, label in _store_names(stores):
        letters = compact(phrase)
        pattern = re.compile(
            r"(?:\b(?:in|at|near|from)\s+(?:the\s+)?)?\b"
            + r"[\s-]*".join(map(re.escape, letters))
            + r"\b(?:\s+(?:stores?|branch(?:es)?|showrooms?|outlets?|shops?))?",
            _FLAGS,
        )
        for match in pattern.finditer(reader.work):
            result.store_ids.update(store_ids)
            reader.add("store", label, *match.span())

    # Exact colour names, however they are spaced: "deep blue", "deepblue",
    # "jet black" (for Jetblack). A single word typed for a one-word colour
    # is left to the word check below, so "silver" finds every silver.
    for colour in sorted(colours, key=len, reverse=True):
        parts = normalise(colour).split()
        letters = "".join(parts)
        if len(letters) < 6 or all(part in product_words for part in parts):
            continue
        pattern = re.compile(r"\b" + r"[\s-]*".join(map(re.escape, letters)) + r"\b", _FLAGS)
        for match in pattern.finditer(reader.work):
            if len(parts) == 1 and not re.search(r"[\s-]", match.group()):
                continue
            result.colours.add(colour)
            reader.add("colour", colour, *match.span())

    # Single words: brands, colours, filler, and the rest (product names).
    brand_by_word = {compact(brand): brand for brand in brands}
    leftover: list[str] = []
    for match in re.finditer(r"[^\W_]+", reader.work):
        word = normalise(match.group())
        if not word:
            continue
        if word in brand_by_word:
            result.brands.add(brand_by_word[word])
            reader.add("brand", brand_by_word[word], *match.span())
        elif word in _CATEGORY_WORDS:
            result.asked_for_phones = True
        elif word in _ACCESSORY_WORDS:
            result.categories.update(_ACCESSORY_WORDS[word])
        elif word in product_words:
            leftover.append(match.group())
        elif word in _FILLER_WORDS:
            continue
        elif matches := _colours_for(word, colours):
            result.colours.update(matches)
            label = matches[0] if len(matches) == 1 else _capitalise(word)
            reader.add("colour", label, *match.span())
        else:
            leftover.append(match.group())

    result.text = " ".join(leftover)
    # Phones unless an accessory was named or asked for: "cheapest samsung"
    # and "iphone under 60000" stay phone searches.
    typed_accessory = any(normalise(word) in accessory_words for word in leftover) or any(
        compact(brand) in accessory_words for brand in result.brands
    )
    if result.asked_for_phones or (not result.categories and not typed_accessory):
        result.categories.add("smartphones")
    result.understood.sort(key=lambda item: item.start)  # in the order typed
    return result


def _category_of(variant) -> str:
    product = getattr(variant, "product", None)
    category = getattr(product, "category", None)
    return getattr(category, "slug", None) or "smartphones"


def _store_names(stores) -> list[tuple[str, list[int], str]]:
    """
    Every way a store can be named, longest first: (phrase, store ids, chip
    label). A city names all its stores; an area names just one.
    """
    by_city: dict[str, list[StoreRef]] = {}
    for store in stores:
        by_city.setdefault(store.city, []).append(store)
    names: list[tuple[str, list[int], str]] = []
    for city, city_stores in by_city.items():
        ids = [store.id for store in city_stores]
        label = f"{city} store" if len(ids) == 1 else f"{city} stores"
        names.append((city, ids, label))
        names += [(alias, ids, label) for alias, target in _CITY_SYNONYMS.items() if target == compact(city)]
        for store in city_stores:
            if store.area and len(compact(store.area)) >= 5:
                names.append((store.area, [store.id], f"{store.area}, {city}"))
    return sorted(names, key=lambda name: len(compact(name[0])), reverse=True)


def _colours_for(word: str, colours: list[str]) -> list[str]:
    """
    Catalogue colours a word names: "black" -> Black, Titanium Black,
    Jetblack... Very short words aren't matched, to avoid surprises.
    """
    word = _COLOUR_SYNONYMS.get(word, word)
    if len(word) < 3 or not word.isalpha():
        return []
    found = []
    for colour in colours:
        joined = compact(colour)
        if word in words(colour) or (len(word) >= 4 and (joined.startswith(word) or joined.endswith(word))):
            found.append(colour)
    return found
