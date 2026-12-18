"""Approximate coordinates for an Indian PIN code, entirely offline.

Used only to find the nearest stores when a searched 6-digit PIN has no
store of its own. The coordinates are rough public centres of the postal
district (from the first three digits) or, failing that, of the postal
circle (first two digits): good enough to sort stores by distance, never a
real address. Nothing here is stored or logged.

India Post PINs: the first digit is the zone (1-8 geographic; 9 is the Army
Postal Service, which has no fixed place), the first two the postal circle,
the first three the sorting district.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.pincodes import states_for_pin

PIN_RE = re.compile(r"^[1-8][0-9]{5}$")

# Sorting districts (first three digits): (lat, lng, place). Dense where the
# stores are: Hyderabad/Telangana, Bengaluru/Karnataka, Chennai/Tamil Nadu,
# Mumbai/Maharashtra and Delhi NCR, plus other large cities.
DISTRICTS: dict[str, tuple[float, float, str]] = {
    # Telangana
    "500": (17.385, 78.487, "Hyderabad"),
    "501": (17.30, 78.25, "Ranga Reddy"),
    "502": (17.62, 78.08, "Sangareddy"),
    "503": (18.67, 78.09, "Nizamabad"),
    "504": (19.07, 78.35, "Adilabad"),
    "505": (18.44, 79.13, "Karimnagar"),
    "506": (17.97, 79.59, "Warangal"),
    "507": (17.25, 80.15, "Khammam"),
    "508": (17.05, 79.27, "Nalgonda"),
    "509": (16.74, 78.00, "Mahabubnagar"),
    # Andhra Pradesh
    "515": (14.68, 77.60, "Anantapur"),
    "516": (14.47, 78.82, "Kadapa"),
    "517": (13.63, 79.42, "Tirupati"),
    "518": (15.83, 78.04, "Kurnool"),
    "520": (16.51, 80.65, "Vijayawada"),
    "521": (16.30, 80.90, "Krishna"),
    "522": (16.31, 80.44, "Guntur"),
    "523": (15.51, 80.05, "Ongole"),
    "524": (14.44, 79.99, "Nellore"),
    "530": (17.69, 83.22, "Visakhapatnam"),
    "533": (16.99, 81.78, "Rajahmundry"),
    # Karnataka
    "560": (12.972, 77.594, "Bengaluru"),
    "561": (13.30, 77.70, "Bengaluru Rural"),
    "562": (12.95, 77.25, "Ramanagara"),
    "563": (13.14, 78.13, "Kolar"),
    "570": (12.30, 76.64, "Mysuru"),
    "571": (12.40, 76.40, "Mysuru Rural"),
    "572": (13.34, 77.10, "Tumakuru"),
    "573": (13.00, 76.10, "Hassan"),
    "574": (12.90, 75.00, "Dakshina Kannada"),
    "575": (12.91, 74.86, "Mangaluru"),
    "576": (13.34, 74.75, "Udupi"),
    "577": (13.93, 75.57, "Shivamogga"),
    "580": (15.36, 75.12, "Hubballi-Dharwad"),
    "581": (14.80, 74.70, "Uttara Kannada"),
    "582": (15.43, 75.63, "Gadag"),
    "583": (15.14, 76.92, "Ballari"),
    "584": (16.20, 77.36, "Raichur"),
    "585": (17.33, 76.83, "Kalaburagi"),
    "586": (16.83, 75.71, "Vijayapura"),
    "587": (16.18, 75.70, "Bagalkot"),
    "590": (15.85, 74.50, "Belagavi"),
    "591": (16.00, 74.70, "Belagavi Rural"),
    # Tamil Nadu
    "600": (13.083, 80.270, "Chennai"),
    "601": (13.10, 80.05, "Tiruvallur"),
    "602": (13.14, 79.91, "Tiruvallur"),
    "603": (12.69, 79.98, "Chengalpattu"),
    "604": (12.20, 79.40, "Villupuram"),
    "605": (11.94, 79.81, "Puducherry"),
    "606": (12.23, 79.07, "Tiruvannamalai"),
    "607": (11.75, 79.75, "Cuddalore"),
    "608": (11.40, 79.70, "Chidambaram"),
    "609": (10.77, 79.84, "Nagapattinam"),
    "610": (10.77, 79.64, "Thiruvarur"),
    "611": (10.77, 79.84, "Nagapattinam"),
    "612": (10.96, 79.38, "Kumbakonam"),
    "613": (10.79, 79.14, "Thanjavur"),
    "614": (10.38, 78.82, "Pudukkottai"),
    "620": (10.79, 78.70, "Tiruchirappalli"),
    "621": (11.23, 78.88, "Perambalur"),
    "622": (10.38, 78.82, "Pudukkottai"),
    "623": (9.37, 78.83, "Ramanathapuram"),
    "624": (10.36, 77.98, "Dindigul"),
    "625": (9.93, 78.12, "Madurai"),
    "626": (9.58, 77.96, "Virudhunagar"),
    "627": (8.73, 77.70, "Tirunelveli"),
    "628": (8.76, 78.13, "Thoothukudi"),
    "629": (8.18, 77.41, "Kanyakumari"),
    "630": (9.85, 78.48, "Sivaganga"),
    "631": (12.83, 79.70, "Kanchipuram"),
    "632": (12.92, 79.13, "Vellore"),
    "635": (12.52, 78.21, "Krishnagiri"),
    "636": (11.66, 78.15, "Salem"),
    "637": (11.22, 78.17, "Namakkal"),
    "638": (11.34, 77.72, "Erode"),
    "639": (10.96, 78.08, "Karur"),
    "641": (11.02, 76.96, "Coimbatore"),
    "642": (10.66, 77.00, "Pollachi"),
    "643": (11.41, 76.70, "Nilgiris"),
    # Maharashtra
    "400": (19.076, 72.878, "Mumbai"),
    "401": (19.40, 72.85, "Palghar"),
    "410": (19.03, 73.03, "Navi Mumbai"),
    "411": (18.52, 73.86, "Pune"),
    "412": (18.60, 74.00, "Pune Rural"),
    "413": (17.66, 75.91, "Solapur"),
    "414": (19.09, 74.74, "Ahmednagar"),
    "415": (17.68, 74.00, "Satara"),
    "416": (16.70, 74.24, "Kolhapur"),
    "421": (19.24, 73.13, "Kalyan"),
    "422": (20.00, 73.79, "Nashik"),
    "423": (20.55, 74.53, "Malegaon"),
    "424": (20.90, 74.77, "Dhule"),
    "425": (21.00, 75.56, "Jalgaon"),
    "431": (19.88, 75.34, "Chhatrapati Sambhajinagar"),
    "440": (21.15, 79.09, "Nagpur"),
    "441": (21.20, 79.10, "Nagpur Rural"),
    "442": (19.96, 79.30, "Chandrapur"),
    "444": (20.71, 77.00, "Akola"),
    "445": (20.39, 78.12, "Yavatmal"),
    # Delhi NCR
    "110": (28.614, 77.209, "Delhi"),
    "121": (28.41, 77.32, "Faridabad"),
    "122": (28.46, 77.03, "Gurugram"),
    "124": (28.90, 76.60, "Rohtak"),
    "131": (28.99, 77.02, "Sonipat"),
    "201": (28.57, 77.39, "Noida & Ghaziabad"),
    "203": (28.40, 77.85, "Bulandshahr"),
    "250": (28.98, 77.71, "Meerut"),
    # Other large cities
    "226": (26.85, 80.95, "Lucknow"),
    "302": (26.91, 75.79, "Jaipur"),
    "380": (23.02, 72.57, "Ahmedabad"),
    "390": (22.31, 73.18, "Vadodara"),
    "395": (21.17, 72.83, "Surat"),
    "452": (22.72, 75.86, "Indore"),
    "462": (23.26, 77.41, "Bhopal"),
    "673": (11.26, 75.78, "Kozhikode"),
    "682": (9.93, 76.27, "Kochi"),
    "695": (8.52, 76.94, "Thiruvananthapuram"),
    "700": (22.57, 88.36, "Kolkata"),
    "751": (20.30, 85.82, "Bhubaneswar"),
    "781": (26.14, 91.74, "Guwahati"),
    "800": (25.59, 85.14, "Patna"),
    "834": (23.34, 85.31, "Ranchi"),
}

# Postal circles (first two digits): rough centres, so every geographic PIN resolves.
CIRCLES: dict[str, tuple[float, float]] = {
    "11": (28.61, 77.21), "12": (29.06, 76.09), "13": (29.40, 76.60), "14": (30.90, 75.85),
    "15": (31.10, 75.40), "16": (30.73, 76.78), "17": (31.90, 77.10), "18": (32.70, 74.90),
    "19": (34.08, 74.80), "20": (27.20, 78.00), "21": (25.45, 81.85), "22": (26.85, 80.95),
    "23": (25.40, 82.50), "24": (29.40, 79.00), "25": (28.90, 78.20), "26": (27.80, 80.10),
    "27": (26.80, 83.30), "28": (27.50, 79.50), "30": (26.91, 75.79), "31": (27.40, 75.00),
    "32": (25.20, 75.85), "33": (28.00, 73.30), "34": (26.30, 73.00), "36": (22.30, 70.80),
    "37": (23.00, 70.20), "38": (23.02, 72.57), "39": (21.80, 73.00), "40": (19.20, 73.00),
    "41": (18.50, 74.00), "42": (20.20, 74.50), "43": (19.50, 76.00), "44": (20.80, 78.50),
    "45": (22.70, 75.90), "46": (23.30, 77.40), "47": (24.50, 78.50), "48": (23.20, 80.00),
    "49": (21.25, 81.63), "50": (17.90, 79.00), "51": (14.90, 78.70), "52": (16.30, 80.40),
    "53": (17.50, 82.50), "56": (13.00, 77.20), "57": (13.00, 75.80), "58": (15.40, 75.40),
    "59": (15.85, 74.50), "60": (12.90, 79.70), "61": (10.80, 79.20), "62": (9.70, 78.10),
    "63": (12.00, 78.50), "64": (11.00, 77.00), "67": (11.25, 75.80), "68": (9.90, 76.40),
    "69": (8.70, 76.80), "70": (22.57, 88.36), "71": (22.80, 88.20), "72": (23.20, 87.50),
    "73": (26.70, 88.40), "74": (23.80, 88.20), "75": (20.30, 85.80), "76": (19.80, 84.00),
    "77": (21.50, 84.50), "78": (26.20, 92.30), "79": (25.50, 93.80), "80": (25.60, 85.10),
    "81": (25.00, 86.50), "82": (24.00, 84.50), "83": (23.50, 86.00), "84": (26.10, 85.40),
    "85": (25.80, 87.50),
}


@dataclass(frozen=True)
class PinPlace:
    pin: str
    lat: float
    lng: float
    region: str  # e.g. "Sangareddy, Telangana"
    precision: str  # "district" or "circle"


def resolve_pin(pin: str) -> PinPlace | None:
    """Rough centre of a 6-digit PIN's district (or circle); None if it isn't a geographic PIN."""
    pin = pin.strip()
    if not PIN_RE.match(pin):
        return None
    states = states_for_pin(pin)
    state = states[0] if states else None
    district = DISTRICTS.get(pin[:3])
    if district:
        lat, lng, place = district
        region = f"{place}, {state}" if state and state != place else place
        return PinPlace(pin, lat, lng, region, "district")
    circle = CIRCLES.get(pin[:2])
    if circle:
        return PinPlace(pin, circle[0], circle[1], state or "India", "circle")
    return None
