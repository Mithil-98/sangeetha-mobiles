"""
Special kinds of search, recognised before the usual smart search reads
the rest of the query:

- Upgrade:    "upgrade from iPhone 15", "better than pixel 10 pro"
- Monthly:    "under 4000/month", "4k per month", "emi 4000"
              (fictional sample EMI, see pricing_samples)
- Exchange:   "with exchange under 60000" (fictional sample exchange)
- Combo:      "2 phones under 1.5 lakh", "three phones under 200000"
              (multi-phone budget solver; 2-3 phones, the compare limit)

Each recogniser returns what it found and the query with that phrase
blanked out (same length, so smart search's positions still line up with
the text it is given).
"""

import re
from dataclasses import dataclass

from app.smart_query import format_inr, parse_amount

_FLAGS = re.IGNORECASE
_AMOUNT = r"(?:₹\s*|rs\.?\s*)?\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|lakhs?|lacs?|l)?"

MAX_COMBO = 3  # the compare page's limit
MIN_COMBO = 2

_NUMBER_WORDS = {"two": 2, "three": 3, "four": 4, "five": 5, "couple of": 2, "a couple of": 2, "pair of": 2}


def _blank(text: str, start: int, end: int) -> str:
    return text[:start] + " " * (end - start) + text[end:]


def _amount(text: str) -> int | None:
    parsed = parse_amount(text)
    return parsed[0] if parsed and parsed[0] > 0 else None


@dataclass
class Upgrade:
    model: str  # the phone to upgrade from, as typed


_UPGRADE = re.compile(
    r"^\s*(?:an?\s+)?(?:upgrade|upgrading|switch(?:ing)?|better\s+phone|better)\s+"
    r"(?:from|than|over|for|to\s+replace)\s+(?:my\s+|an?\s+|the\s+)?(?P<model>.+?)\s*$",
    _FLAGS,
)


def parse_upgrade(query: str) -> Upgrade | None:
    match = _UPGRADE.match(query)
    if not match:
        return None
    model = match["model"].strip()
    return Upgrade(model) if model else None


@dataclass
class Monthly:
    amount: int
    label: str
    start: int
    end: int


_MONTHLY = re.compile(
    rf"(?:\b(?:under|below|within|upto|up\s+to|max(?:imum)?|less\s+than|budget(?:\s+of)?)\s+)?"
    rf"(?P<a1>{_AMOUNT})\s*(?:/|per|a|an|every|each)\s*(?:month|mo|mnth|mth)\b"
    rf"|\b(?:emi|monthly(?:\s+budget)?|monthly\s+emi)\s+(?:of\s+|under\s+|below\s+|upto\s+|up\s+to\s+)?"
    rf"(?P<a2>{_AMOUNT})",
    _FLAGS,
)


def parse_monthly(query: str) -> tuple[Monthly | None, str]:
    match = _MONTHLY.search(query)
    if not match:
        return None, query
    amount = _amount((match["a1"] or match["a2"] or "").strip())
    if not amount:
        return None, query
    label = f"Under {format_inr(amount)}/month (sample EMI)"
    return Monthly(amount, label, *match.span()), _blank(query, *match.span())


_EXCHANGE = re.compile(r"\b(?:with|after|using|on|including)\s+(?:an?\s+|my\s+)?(?:exchange|trade[\s-]?in)\b", _FLAGS)


def parse_exchange(query: str) -> tuple[tuple[int, int] | None, str]:
    match = _EXCHANGE.search(query)
    if not match:
        return None, query
    return match.span(), _blank(query, *match.span())


@dataclass
class Combo:
    size: int  # phones in each combo, 2-3
    asked: int  # what was typed, e.g. 5 (then capped)
    start: int
    end: int


_COMBO = re.compile(
    r"\b(?P<n>\d|two|three|four|five|(?:a\s+)?couple\s+of|pair\s+of)\s+"
    r"(?:phones?|mobiles?|smartphones?|handsets?|devices?)\b",
    _FLAGS,
)


def parse_combo(query: str) -> tuple[Combo | None, str]:
    match = _COMBO.search(query)
    if not match:
        return None, query
    raw = match["n"].lower()
    asked = int(raw) if raw.isdigit() else _NUMBER_WORDS.get(" ".join(raw.split()), 0)
    if asked < MIN_COMBO:
        return None, query
    size = min(asked, MAX_COMBO)
    return Combo(size, asked, *match.span()), _blank(query, *match.span())
