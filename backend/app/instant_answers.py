"""
Instant answers: quick-link cards for searches that are questions about
the store rather than a phone ("warranty", "returns", "emi", "help"...).

The cards only link to pages that exist on this site. Their text is a
development placeholder: this portfolio project has no real store
policies, and the cards say so rather than invent terms.
"""

import re
from dataclasses import dataclass

PLACEHOLDER = "Sample text: development placeholder, not a real store policy."


@dataclass(frozen=True)
class InstantAnswer:
    id: str
    title: str
    body: str
    links: tuple[tuple[str, str], ...]  # (label, href)


_ANSWERS: list[tuple[str, InstantAnswer]] = [
    (
        r"warrant(?:y|ies)|guarantee|repair|service\s+cent(?:er|re)",
        InstantAnswer("warranty", "Warranty", "Warranty details will appear here.", (("Contact", "/contact"),)),
    ),
    (
        r"returns?|replace(?:ment)?s?|refunds?|cancel(?:lation)?",
        InstantAnswer(
            "returns", "Returns and refunds", "How returns, replacements and refunds work will appear here.",
            (("Returns", "/returns"), ("Your orders", "/account")),
        ),
    ),
    (
        r"emi|instal(?:l)?ments?|no[\s-]cost|monthly\s+payments?|finance",
        InstantAnswer(
            "emi", "EMI", "Search with a monthly budget, e.g. \u201cunder 4000/month\u201d, to see sample EMI prices.",
            (("Offers", "/offers"),),
        ),
    ),
    (
        r"exchange|trade[\s-]?in|old\s+phone",
        InstantAnswer(
            "exchange", "Exchange", "Search \u201cwith exchange under 60000\u201d to see sample prices after exchange.",
            (("Offers", "/offers"),),
        ),
    ),
    (
        r"deliver(?:y|ies)|shipping|courier|dispatch",
        InstantAnswer("delivery", "Delivery", "Delivery times and charges will appear here.", (("Track an order", "/orders"),)),
    ),
    (
        r"track(?:ing)?(?:\s+(?:my\s+)?orders?)?|order\s+status|where\s+is\s+my\s+order|my\s+orders?",
        InstantAnswer(
            "orders", "Track an order", "See your orders and their status.",
            (("Your orders", "/account"), ("Track an order", "/orders")),
        ),
    ),
    (
        r"help|support|customer\s+care|contact|call\s+us|complaints?",
        InstantAnswer("help", "Help and contact", "Ways to get help will appear here.", (("Contact", "/contact"),)),
    ),
]
_COMPILED = [(re.compile(rf"\b(?:{pattern})\b", re.IGNORECASE), answer) for pattern, answer in _ANSWERS]


def find_answers(query: str) -> list[InstantAnswer]:
    """The cards a search asks for, in a fixed order, without repeats."""
    return [answer for pattern, answer in _COMPILED if pattern.search(query)]
