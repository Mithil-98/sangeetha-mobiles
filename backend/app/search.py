"""
Search matching for the Spotlight search: which products, brands and
categories match what the customer typed.

Everything is matched against the catalogue itself (brand, product name,
category name), so search can never suggest something that isn't sold.
The catalogue is small, so matching is done here in Python, in memory.
"""

import re
import unicodedata
from dataclasses import dataclass, field

_NON_WORD = re.compile(r"[^a-z0-9]+")
# Split "iphone16" into "iphone 16" and "16pro" into "16 pro".
_LETTER_DIGIT = re.compile(r"(?<=[a-z])(?=[0-9])|(?<=[0-9])(?=[a-z])")


def normalise(text: str) -> str:
    """Lower case, accents removed, punctuation turned into spaces."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return _NON_WORD.sub(" ", text.lower()).strip()


def words(text: str) -> list[str]:
    """The words of a text, with letters and digits split apart."""
    return _LETTER_DIGIT.sub(" ", normalise(text)).split()


def compact(text: str) -> str:
    """The text with all spaces removed: "iPhone 16 Pro" -> "iphone16pro"."""
    return normalise(text).replace(" ", "")


@dataclass
class Searchable:
    """One thing that can be found, with the words it can be found by."""

    key: object
    # Names it is known by, e.g. ["iPhone 16", "Apple iPhone 16"]. A name
    # that starts with what was typed ranks highest.
    names: list[str]
    words: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.words:
            self.words = sorted({word for name in self.names for word in words(name)})


def _joined_match(query_compact: str, names: list[str]) -> bool:
    """
    True if the query, typed without spaces, lines up with the start of a
    word: "s25ultra" matches "Galaxy S25 Ultra", but "xyz" doesn't match
    "Galaxy Z" just because the letters happen to appear in a row.
    """
    for name in names:
        name_words = words(name)
        for start in range(len(name_words)):
            if "".join(name_words[start:]).startswith(query_compact):
                return True
    return False


def match_score(query: str, item: Searchable) -> int:
    """
    How well the query matches (0 = no match). Every word typed must be the
    start of one of the item's words, in any order, so "pro 16" finds
    "iPhone 16 Pro" and "gal" finds "Galaxy".
    """
    query_words = words(query)
    if not query_words:
        return 0

    names = [compact(name) for name in item.names]
    query_compact = compact(query)

    if all(any(word.startswith(q) for word in item.words) for q in query_words):
        score = 50
    elif _joined_match(query_compact, item.names):
        # Typed without spaces, e.g. "iphone16pro" or "s25ultra".
        score = 30
    else:
        return 0

    if any(name.startswith(query_compact) for name in names):
        score += 40  # the name starts with what was typed
    elif any(word == query_words[0] for word in item.words):
        score += 10  # a whole word matched
    return score


def rank(query: str, items: list[Searchable], limit: int) -> list[Searchable]:
    """Matching items, best first. Equal scores keep the catalogue's order."""
    scored = [(match_score(query, item), index, item) for index, item in enumerate(items)]
    matches = [entry for entry in scored if entry[0] > 0]
    matches.sort(key=lambda entry: (-entry[0], entry[1]))
    return [item for _score, _index, item in matches[:limit]]
