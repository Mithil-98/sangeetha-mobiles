"""Which state or union territory a PIN code belongs to.

Matched on the first two or three digits (India Post's postal zones). Must
match pinPrefixes in src/config/pinPrefixes.ts, which gives the same answer
in the browser. The longest matching prefix wins: 403 (Goa) beats 40
(Maharashtra). Prefixes that cross a border are listed for both states, and
both are accepted, for example 160 (Chandigarh and Mohali, Punjab).
"""

PIN_PREFIXES: dict[str, tuple[str, ...]] = {
    "Andaman and Nicobar Islands": ("744",),
    "Andhra Pradesh": ("51", "52", "53", "533"),
    "Arunachal Pradesh": ("790", "791", "792"),
    "Assam": ("78",),
    "Bihar": ("80", "81", "82", "83", "84", "85"),
    "Chandigarh": ("160",),
    "Chhattisgarh": ("49",),
    "Dadra and Nagar Haveli and Daman and Diu": ("362", "396"),
    "Delhi": ("110",),
    "Goa": ("403",),
    "Gujarat": ("36", "37", "38", "39", "362", "396"),
    "Haryana": ("12", "13"),
    "Himachal Pradesh": ("17",),
    "Jammu and Kashmir": ("18", "19", "194"),
    "Jharkhand": ("81", "82", "83"),
    "Karnataka": ("56", "57", "58", "59"),
    "Kerala": ("67", "68", "69", "673", "682"),
    "Ladakh": ("194",),
    "Lakshadweep": ("682",),
    "Madhya Pradesh": ("45", "46", "47", "48"),
    "Maharashtra": ("40", "41", "42", "43", "44"),
    "Manipur": ("795",),
    "Meghalaya": ("793", "794"),
    "Mizoram": ("796",),
    "Nagaland": ("797", "798"),
    "Odisha": ("75", "76", "77"),
    "Puducherry": ("533", "605", "607", "609", "673"),
    "Punjab": ("14", "15", "160"),
    "Rajasthan": ("30", "31", "32", "33", "34"),
    "Sikkim": ("737",),
    "Tamil Nadu": ("60", "61", "62", "63", "64", "605", "607", "609"),
    "Telangana": ("50",),
    "Tripura": ("799",),
    "Uttar Pradesh": ("20", "21", "22", "23", "24", "25", "26", "27", "28", "244", "246", "247", "262"),
    "Uttarakhand": ("244", "246", "247", "248", "249", "262", "263"),
    "West Bengal": ("70", "71", "72", "73", "74"),
}


def states_for_pin(pin: str) -> list[str]:
    """The states a 6-digit PIN code can belong to (empty if none)."""
    best = 0
    states: list[str] = []
    for state, prefixes in PIN_PREFIXES.items():
        length = max((len(p) for p in prefixes if pin.startswith(p)), default=0)
        if length == 0 or length < best:
            continue
        if length > best:
            best, states = length, []
        states.append(state)
    return states
