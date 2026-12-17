"""
One place that turns the many ways people type (and say) a search into the
words the catalogue uses, before smart search reads it.

- Hindi and Telugu, in their own scripts or Romanized: "सस्ता फ़ोन" and
  "sasta phone" -> cheapest phone, "50 వేల లోపు" -> under 50 thousand,
  "నలుపు ఐఫోన్" / "nalupu iphone" -> black iphone, "manchi battery" ->
  battery. The word lists live in query_lexicon.
- Spoken numbers, as voice search writes them: "eye phone sixteen two
  fifty six gb" -> iphone 16 256 gb.
- Short forms and spellings: "ip 16" -> iphone 16, "pm" -> pro max,
  "1000gb" -> 1tb, "gigs" -> gb.

It only rewrites words into catalogue terms and filters search already
understands. It never adds facts: "accha camera" becomes "camera", which
smart search answers honestly ("camera ranking isn't available yet")
because the catalogue has no camera specs.

Words in an Indian script that aren't in the lists are left out (and
shown as left out) when the rest of the search still means something, so
one unknown word doesn't turn a good search into zero results.

Pure text in, text out: no database, easy to test.
"""

import re
import unicodedata
from dataclasses import dataclass, field

from app import query_lexicon as lexicon

_FLAGS = re.IGNORECASE

# Looks like a SKU or model code: letters/digits in 3+ dash-joined parts,
# e.g. DEV-IP16-128-PNK. Searches containing one are never rewritten.
SKU_LIKE = re.compile(r"\b[A-Za-z0-9]+(?:-[A-Za-z0-9]+){2,}\b")


@dataclass
class Normalized:
    text: str
    # (what was typed, what it became), for the X-ray view and tests
    hits: list[tuple[str, str]] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.hits)


# ---------------------------------------------------------------------------
# Phrase rewrites, applied in order. Each is (pattern, replacement).
# ---------------------------------------------------------------------------

_AMOUNT = r"(?:₹\s*)?\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|lakhs?|lacs?|l)?"

_PHRASES: list[tuple[str, str]] = [
    # Amount first, then "below" in Hindi: "50 hazaar ke andar" -> "under 50 thousand"
    (r"\b(hazaar|hazar|hajar|hazzar|velu|vela|veyyi|veyi)\b", "thousand"),
    # "dedh lakh" (one and a half), "dhai lakh" (two and a half)
    (r"\bdedh\s+(lakhs?|thousand)\b", r"1.5 \1"),
    (r"\bdhai\s+(lakhs?|thousand)\b", r"2.5 \1"),
    (
        rf"(?P<amount>{_AMOUNT})\s+(?:ke\s+andar|ke\s+neeche|ke\s+niche|se\s+kam|tak|ke\s+under|"
        r"or\s+less|and\s+below|or\s+below|lopu|lopala|kante\s+t(?:h)?akkuva|kulla|olage)\b",
        r"under \g<amount>",
    ),
    # Cheap and expensive
    (r"\b(?:sabse\s+)?(?:sasta|sasti|saste|kam\s+daam\s+(?:wala|wali|ka)?|kam\s+keemat|"
     r"kam\s+kimat|budget\s+wala)\b", "cheapest"),
    (r"\b(?:sabse\s+)?(?:mehenga|mehnga|mahanga|mehngi|mehenge)\b", "most expensive"),
    # Telugu: "takkuva dhara" (low price), "ekkuva dhara" (high price)
    (r"\b(?:t(?:h)?akkuva(?:\s+dhara(?:lo)?)?|chauka|chowka)\b", "cheapest"),
    (r"\bekkuva\s+(battery|camera|storage|display|screen)\b", r"\1"),
    (r"\b(?:ekkuva(?:\s+dhara(?:lo)?)?|khareedaina|kharidaina)\b", "most expensive"),
    # "Good camera / battery" in Hindi, Telugu, Tamil, Kannada
    (r"\b(?:accha|acha|achha|acchi|achhi|achi|badhiya|badiya|manchi|nalla|chennagi(?:ruva)?|"
     r"mast|zabardast)\s+(camera|battery|display|screen|performance)\b", r"\1"),
    (r"\b(?:badi|lambi|zyada|jyada)\s+battery\b", "battery"),
    # Units
    (r"\b1000\s*gb\b", "1tb"),
    (r"\b(\d+)\s*(?:gigs?|gigabytes?|gbs)\b", r"\1 gb"),
    (r"\b(\d+)\s*(?:terabytes?|tera)\b", r"\1 tb"),
    # A bare storage size is storage: "iphone 16 256" -> "iphone 16 256 gb"
    (r"(?<![₹\d,.])\b(128|256|512)\b(?!\s*(?:gb|tb|k\b|thousand|lakhs?|lacs?|/|-|,|\.\d|\d))", r"\1 gb"),
    # Brand and model short forms
    (r"\b(?:eye|i|ai)[\s-]+phone\b", "iphone"),
    (r"\b(?:aiphone|aifone|iphon|ifone|ayfone)\b", "iphone"),
    (r"\bip[\s-]*(?!6[78]\b)(?=\d{1,2}\b)", "iphone "),
    (r"\bpro[\s-]*max\b", "pro max"),
    (r"\bpm\b", "pro max"),
    (r"\b(?:samsang|samsumg|samung)\b", "samsung"),
    (r"\bone[\s-]+plus\b", "oneplus"),
    (r"\bs(\d{2})\s*u\b", r"s\1 ultra"),
    # Spellings
    (r"\bcolor(s|ed)?\b", r"colour\1"),
    (r"\bgray\b", "grey"),
]
_COMPILED = [(re.compile(pattern, _FLAGS), replacement) for pattern, replacement in _PHRASES]
# The unit rules run again after spoken numbers: "one terabyte" -> "1 terabyte" -> "1 tb"
_UNIT_RULES = [(re.compile(p, _FLAGS), r) for p, r in _PHRASES if "gigs" in p or "terabytes" in p or "1000" in p]
_STORAGE_AFTER_SPOKEN = re.compile(_PHRASES[[i for i, (p, _r) in enumerate(_PHRASES) if "128|256|512" in p][0]][0], _FLAGS)

# Words that carry no meaning in Hindi / Telugu / Tamil / Kannada searches.
_FILLER = lexicon.FILLER

# ---------------------------------------------------------------------------
# Spoken numbers: "two fifty six" -> 256, "one twenty eight" -> 128,
# "sixteen" -> 16, "one lakh" -> 1 lakh
# ---------------------------------------------------------------------------

_UNITS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9,
}
_TEENS = {
    "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15,
    "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
}
_TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
    "eighty": 80, "ninety": 90,
}
_NUMBER_WORDS = set(_UNITS) | set(_TEENS) | set(_TENS)
# A lone number word is only a number next to one of these ("one" alone is
# usually just a word: "the cheapest one").
_NUMBER_CONTEXT_AFTER = {
    "gb", "tb", "lakh", "lakhs", "lac", "lacs", "thousand", "k", "pro", "plus", "ultra",
    "terabyte", "terabytes", "gigabyte", "gigabytes", "gigs",
}
_STORAGE_SIZES = {"64", "128", "256", "512"}
_NUMBER_CONTEXT_BEFORE = {"iphone", "galaxy", "pixel", "s", "note", "fold", "flip", "oneplus", "nord", "redmi", "xiaomi"}


def _chunks_to_digits(tokens: list[str]) -> str:
    """["two", "fifty", "six"] -> "256" (each spoken group written in turn)."""
    digits = ""
    i = 0
    while i < len(tokens):
        token = tokens[i]
        if token in _TENS:
            value = _TENS[token]
            if i + 1 < len(tokens) and tokens[i + 1] in _UNITS and tokens[i + 1] != "zero":
                value += _UNITS[tokens[i + 1]]
                i += 1
            digits += str(value)
        elif token in _TEENS:
            digits += str(_TEENS[token])
        else:
            digits += str(_UNITS[token])
        i += 1
    return digits


def _spoken_numbers(text: str, hits: list[tuple[str, str]]) -> str:
    tokens = text.split(" ")
    out: list[str] = []
    i = 0
    while i < len(tokens):
        if tokens[i] in _NUMBER_WORDS:
            j = i
            while j < len(tokens) and tokens[j] in _NUMBER_WORDS:
                j += 1
            run = tokens[i:j]
            after = tokens[j] if j < len(tokens) else ""
            before = out[-1] if out else ""
            first = 2 if len(run) > 2 and run[0] in _TENS and run[1] in _UNITS and run[1] != "zero" else 1
            if before in _NUMBER_CONTEXT_BEFORE and _chunks_to_digits(run[first:]) in _STORAGE_SIZES:
                # A model number, then a storage size: "iphone sixteen two
                # fifty six" is iphone 16 256, not 16256.
                for group in (run[:first], run[first:]):
                    digits = _chunks_to_digits(group)
                    hits.append((" ".join(group), digits))
                    out.append(digits)
            elif len(run) >= 2 or after in _NUMBER_CONTEXT_AFTER or before in _NUMBER_CONTEXT_BEFORE:
                digits = _chunks_to_digits(run)
                hits.append((" ".join(run), digits))
                out.append(digits)
            else:
                out.extend(run)
            i = j
        else:
            out.append(tokens[i])
            i += 1
    return " ".join(out)


_EDGE_PUNCTUATION = "।॥,.?!;:\"'()"


def _script_word(word: str) -> tuple[str, str] | None:
    """(kind, Latin) for one word in an Indian script, or None if unknown."""
    folded = lexicon.fold(word)
    if folded in lexicon.SCRIPT_NUMBERS:
        return "number", lexicon.SCRIPT_NUMBERS[folded]
    if folded in lexicon.SCRIPT_WORDS:
        return "word", lexicon.SCRIPT_WORDS[folded]
    # Telugu joins little words on: "వేలలోపు" = "వేల" + "లోపు"
    for suffix, meaning in sorted(lexicon.TELUGU_SUFFIXES.items(), key=lambda item: -len(item[0])):
        stem = folded[: -len(suffix)]
        if folded.endswith(suffix) and stem:
            found = lexicon.SCRIPT_WORDS.get(stem) or lexicon.SCRIPT_NUMBERS.get(stem)
            if found:
                kind = "number" if stem in lexicon.SCRIPT_NUMBERS else "word"
                return kind, f"{found} {meaning}".strip()
    return None


def _read_scripts(text: str, hits: list[tuple[str, str]]) -> str:
    """
    Devanagari and Telugu words -> the Latin words the rules below read.
    Number words become digits ("पचास हज़ार" -> 50 hazaar), except "एक" /
    "ఒక" (one, or just "a") with no multiplier after it, which is dropped.
    """
    ascii_digits = lexicon.to_ascii_digits(text)
    if ascii_digits != text:
        hits.append((text, ascii_digits))
        text = ascii_digits
    if not lexicon.is_indic(text):
        return text
    words = [w.strip(_EDGE_PUNCTUATION) for w in text.split(" ")]
    read: list[tuple[str, str, str]] = []  # (typed, kind, Latin)
    for word in words:
        if not word:
            continue
        found = _script_word(word) if lexicon.is_indic(word) else None
        if found:
            read.append((word, found[0], found[1]))
        else:
            read.append((word, "keep", word))
    out: list[str] = []
    for index, (typed, kind, latin) in enumerate(read):
        if kind == "number":
            following = read[index + 1][2].split(" ")[0].lower() if index + 1 < len(read) else ""
            if latin == "1" and following not in lexicon.NUMBER_MULTIPLIERS:
                hits.append((typed, ""))  # "एक फोन" is "a phone", not "1 phone"
            else:
                hits.append((typed, latin))
                out.append(latin)
        elif kind == "word":
            hits.append((typed, latin))
            out.append(latin)
        else:
            out.append(typed)
    return " ".join(out)


def normalize_query(query: str, *, smart: bool = True) -> Normalized:
    """
    The query in catalogue terms. With smart=False (Strict mode) only
    spacing and accents are tidied: what was typed is what is searched.
    """
    text = unicodedata.normalize("NFKC", query)
    text = " ".join(text.split())
    if not smart or not text or SKU_LIKE.search(text):
        return Normalized(text=text)
    hits: list[tuple[str, str]] = []

    lowered = _read_scripts(text, hits).lower()
    for pattern, replacement in _COMPILED:
        def swap(match: re.Match, replacement=replacement) -> str:
            new = match.expand(replacement)
            if new.lower() != match.group().lower():
                hits.append((match.group(), new))
            return new

        lowered = pattern.sub(swap, lowered)

    # Romanized colours, after the phrase rules ("nalla camera" is Tamil
    # for "good camera"; "nalla iphone" is Telugu for "black iphone").
    coloured = []
    for word in lowered.split(" "):
        colour = lexicon.ROMAN_COLOURS.get(word)
        if colour:
            hits.append((word, colour))
        coloured.append(colour or word)
    lowered = " ".join(coloured)

    lowered = _spoken_numbers(lowered, hits)
    for pattern, replacement in _UNIT_RULES:
        lowered = pattern.sub(lambda m, r=replacement: (hits.append((m.group(), m.expand(r))) or m.expand(r)), lowered)
    lowered = _STORAGE_AFTER_SPOKEN.sub(lambda m: (hits.append((m.group(), m.group() + " gb")) or m.group() + " gb"), lowered)

    kept = []
    for word in lowered.split(" "):
        if word in _FILLER:
            hits.append((word, ""))
        else:
            kept.append(word)
    # Script words not in the lists can't match the catalogue: leave them out
    # while something meaningful is left, and say so in the hits.
    if any(not lexicon.is_indic(word) for word in kept if word):
        for word in [w for w in kept if lexicon.is_indic(w)]:
            hits.append((word, ""))
        kept = [w for w in kept if not lexicon.is_indic(w)]
    result = " ".join(" ".join(kept).split())
    if not hits:
        return Normalized(text=text)  # keep the original casing when nothing changed
    return Normalized(text=result or text, hits=hits)
