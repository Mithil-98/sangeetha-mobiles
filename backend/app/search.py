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


# ---------------------------------------------------------------------------
# Spelling corrections: "samsng" -> "samsung", "galxy" -> "galaxy"
# ---------------------------------------------------------------------------


def edit_distance(a: str, b: str) -> int:
    """
    How many single-letter changes turn a into b: adding, removing or
    replacing a letter, or swapping two neighbouring letters ("iphoen").
    """
    previous_previous: list[int] = []
    previous = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        current = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            current[j] = min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                current[j] = min(current[j], previous_previous[j - 2] + 1)
        previous_previous, previous = previous, current
    return previous[len(b)]


def _allowed_mistakes(word: str) -> int:
    """Short words allow one mistake, longer ones two."""
    return 1 if len(word) <= 5 else 2


def _closest_word(typed: str, vocabulary: list[str]) -> str | None:
    """
    The catalogue word the customer most likely meant, or None if nothing is
    close enough. Also compares with the start of longer words, so a word
    still being typed with a mistake ("samsu" or "galx") is understood.
    """
    best: tuple[int, int, str] | None = None
    for word in vocabulary:
        distance = edit_distance(typed, word)
        if len(typed) >= 4 and len(word) > len(typed):
            distance = min(distance, edit_distance(typed, word[: len(typed)]))
        if distance > _allowed_mistakes(typed):
            continue
        # Fewest mistakes first; then the word that shares more starting letters.
        shared_start = len(_common_prefix(typed, word))
        candidate = (distance, -shared_start, word)
        if best is None or candidate < best:
            best = candidate
    return best[2] if best else None


def _common_prefix(a: str, b: str) -> str:
    length = 0
    while length < min(len(a), len(b)) and a[length] == b[length]:
        length += 1
    return a[:length]


def correct_query(query: str, vocabulary: dict[str, str]) -> str | None:
    """
    The query with misspelt words replaced by catalogue words, or None if
    nothing needed (or could be) corrected. Numbers are never changed, so
    "iphone 15" is never turned into "iphone 16".

    vocabulary maps each catalogue word, as matched ("iphone"), to how the
    catalogue writes it ("iPhone").
    """
    known = sorted(vocabulary)
    letters_only = [word for word in known if not word.isdigit()]
    corrected: list[str] = []
    changed = False
    # Go through what was typed piece by piece, so only a misspelt word is
    # swapped and the rest stays as typed ("galxy s25" -> "galaxy s25").
    for piece in query.split():
        parts = words(piece)
        typed = parts[0] if len(parts) == 1 else None
        if typed is None or typed.isdigit() or len(typed) < 3 or any(w.startswith(typed) for w in known):
            corrected.append(piece)
            continue
        replacement = _closest_word(typed, letters_only)
        corrected.append(vocabulary[replacement] if replacement else piece)
        changed = changed or replacement is not None
    return " ".join(corrected) if changed else None


def vocabulary_of(names: list[str]) -> dict[str, str]:
    """Every word in these names, as matched, mapped to how it is written."""
    vocabulary: dict[str, str] = {}
    for name in names:
        for piece in name.split():
            parts = words(piece)
            for part in parts:
                vocabulary.setdefault(part, piece if len(parts) == 1 else part)
    return vocabulary
