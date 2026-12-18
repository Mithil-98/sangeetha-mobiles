"""Offline PIN lookup and the store locator's nearest-store fallback for PINs with no branch."""

import pytest

from app.pin_lookup import CIRCLES, DISTRICTS, resolve_pin


def test_known_district_resolves_near_its_city():
    place = resolve_pin("502319")
    assert place is not None
    assert place.precision == "district"
    assert place.region == "Sangareddy, Telangana"
    assert 17 < place.lat < 18.5 and 77.5 < place.lng < 78.7


@pytest.mark.parametrize(
    "pin, city",
    [("500081", "Hyderabad"), ("560034", "Bengaluru"), ("600017", "Chennai"), ("400050", "Mumbai"), ("110001", "Delhi")],
)
def test_metro_pins(pin, city):
    place = resolve_pin(pin)
    assert place is not None and place.region.startswith(city)


def test_every_geographic_circle_resolves():
    # Any valid 6-digit PIN in a known postal circle gets a place, even without a district entry.
    for circle in CIRCLES:
        place = resolve_pin(f"{circle}9999")
        assert place is not None, circle
        assert 6 < place.lat < 37 and 68 < place.lng < 98


@pytest.mark.parametrize("pin", ["", "50231", "5023190", "abcdef", "012345", "902319", " 50 23 19"])
def test_invalid_or_non_geographic_pins(pin):
    assert resolve_pin(pin) is None


def test_district_coordinates_are_in_india():
    for prefix, (lat, lng, _) in DISTRICTS.items():
        assert 6 < lat < 37 and 68 < lng < 98, prefix
        assert prefix[:2] in CIRCLES, prefix
