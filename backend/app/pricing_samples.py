"""
Fictional EMI and exchange rules, for development and demos only.

These are NOT real Sangeetha Mobiles offers, rates or exchange values.
Every response and screen that uses them says so. They exist so the
"effective price" features (monthly price, price after exchange) can be
built and tested end to end.

- EMI sample: 12 months at 0% interest; the monthly amount is the price
  divided by 12, rounded up to the next ₹10.
- Exchange sample: a flat ₹8,000 off, only for phones priced above ₹8,000,
  so a price can never become zero or negative.
"""

import math

LABEL = "Fictional development samples, not real offers"

EMI_MONTHS = 12
EMI_RATE_PERCENT = 0
EMI_ROUND_TO = 10

EXCHANGE_FLAT = 8_000
# Only items priced above this get the exchange sample.
EXCHANGE_MIN_PRICE = 8_000
# ...and only phones (the catalogue's phone category).
EXCHANGE_CATEGORIES = {"smartphones"}


def monthly_price(price: float) -> int:
    """The sample EMI per month for a price."""
    return math.ceil(price / EMI_MONTHS / EMI_ROUND_TO) * EMI_ROUND_TO


def max_price_for_monthly(monthly: int) -> int:
    """The highest price whose sample EMI is at most `monthly` a month."""
    return monthly * EMI_MONTHS


def exchange_applies(price: float, category_slug: str | None = "smartphones") -> bool:
    return price > EXCHANGE_MIN_PRICE and (category_slug is None or category_slug in EXCHANGE_CATEGORIES)


def price_after_exchange(price: float, category_slug: str | None = "smartphones") -> float:
    """The price after the sample exchange; unchanged where it doesn't apply."""
    return price - EXCHANGE_FLAT if exchange_applies(price, category_slug) else price


def rules() -> dict:
    """The rules as sent to the browser, so it shows the same numbers."""
    return {
        "label": LABEL,
        "emi_months": EMI_MONTHS,
        "emi_rate_percent": EMI_RATE_PERCENT,
        "emi_round_to": EMI_ROUND_TO,
        "exchange_flat": EXCHANGE_FLAT,
        "exchange_min_price": EXCHANGE_MIN_PRICE,
        "exchange_categories": sorted(EXCHANGE_CATEGORIES),
    }
