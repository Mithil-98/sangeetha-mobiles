"""
Word lists for reading searches typed or spoken in Hindi, Hinglish, Telugu
and Romanized Telugu. Used by query_normalizer; no logic of their own.

How the lists are used:

1. SCRIPT_WORDS turn Devanagari and Telugu script into the Latin words the
   rest of the normaliser already understands. Words whose meaning depends
   on their neighbours ("सस्ता", "తక్కువ", "के अंदर") become their Romanized
   form ("sasta", "takkuva", "ke andar") so the same rules handle typed
   Hinglish, typed Telugu and both scripts. Plain nouns and brand names go
   straight to English ("फ़ोन" -> "phone", "ఐఫోన్" -> "iphone").
2. ROMAN_COLOURS turn Romanized colour words into the English colour words
   the catalogue's colour names use ("kala" / "nalupu" -> "black"). They run
   after the phrase rules, so "nalla camera" (Tamil for "good camera") is
   read as camera before "nalla" (Telugu for "black") is considered.
3. FILLER words are dropped ("chahiye", "కావాలి", "please").

Only words that map to something the catalogue really records (brand,
model words, price, storage, colour, stock) or a word smart search already
handles honestly (camera, battery) are listed, so a mapped search never
turns into English words that cannot match anything.

All keys are folded with fold() before lookup: NFKC, no nukta, no zero-
width joiners, lower case. So "फ़ोन" and "फोन", or "సామ్‌సంగ్" typed with
or without a zero-width non-joiner, are the same key.
"""

import unicodedata

_NUKTA = "\u093c"
_INVISIBLE = {ord("\u200c"): None, ord("\u200d"): None, ord("\ufeff"): None}


def fold(word: str) -> str:
    return unicodedata.normalize("NFKC", word).translate(_INVISIBLE).replace(_NUKTA, "").lower()


def _folded(table: dict[str, str]) -> dict[str, str]:
    return {fold(key): value for key, value in table.items()}


# ---------------------------------------------------------------------------
# Hindi (Devanagari)
# ---------------------------------------------------------------------------

_HINDI: dict[str, str] = {
    # Price: Romanized, so the Hinglish rules read them in context
    "सस्ता": "sasta", "सस्ती": "sasti", "सस्ते": "saste",
    "महंगा": "mehenga", "महँगा": "mehenga", "मेहंगा": "mehenga", "महंगी": "mehngi", "महंगे": "mehenge",
    "दाम": "daam", "कीमत": "keemat", "क़ीमत": "keemat",
    "कम": "kam", "सबसे": "sabse", "बजट": "budget",
    "हज़ार": "hazaar", "हजार": "hazaar", "लाख": "lakh", "करोड़": "crore",
    "के": "ke", "से": "se", "अंदर": "andar", "अन्दर": "andar", "नीचे": "neeche", "तक": "tak",
    "डेढ़": "dedh", "ढाई": "dhai",
    # Quality words: Romanized, dropped before camera/battery or alone
    "अच्छा": "accha", "अच्छी": "acchi", "अच्छे": "acche", "बढ़िया": "badhiya", "बेहतरीन": "badhiya",
    "बड़ी": "badi", "लंबी": "lambi", "ज़्यादा": "zyada", "ज्यादा": "zyada",
    # Things
    "फ़ोन": "phone", "फोन": "phone", "मोबाइल": "mobile", "स्मार्टफोन": "smartphone", "स्मार्टफ़ोन": "smartphone",
    "कैमरा": "camera", "बैटरी": "battery", "डिस्प्ले": "display", "स्क्रीन": "screen",
    "स्टोरेज": "storage", "जीबी": "gb", "टीबी": "tb", "स्टॉक": "stock", "रंग": "colour",
    # Colours
    "काला": "black", "काली": "black", "काले": "black",
    "नीला": "blue", "नीली": "blue", "नीले": "blue",
    "सफ़ेद": "white", "सफेद": "white",
    "गुलाबी": "pink", "लाल": "red", "हरा": "green", "हरी": "green", "हरे": "green",
    "चांदी": "silver", "चाँदी": "silver", "सिल्वर": "silver", "सुनहरा": "gold", "सुनहरी": "gold",
    "नारंगी": "orange", "स्लेटी": "grey", "ग्रे": "grey",
    # Brands and model words
    "आईफोन": "iphone", "आईफ़ोन": "iphone", "आइफोन": "iphone", "एप्पल": "apple", "ऐप्पल": "apple",
    "सैमसंग": "samsung", "गैलेक्सी": "galaxy", "वनप्लस": "oneplus", "गूगल": "google",
    "पिक्सल": "pixel", "पिक्सेल": "pixel", "शाओमी": "xiaomi", "श्याओमी": "xiaomi", "रेडमी": "redmi",
    "प्रो": "pro", "मैक्स": "max", "अल्ट्रा": "ultra", "प्लस": "plus", "मिनी": "mini",
    # Filler: Romanized, then dropped with the Hinglish filler
    "चाहिए": "chahiye", "दिखाओ": "dikhao", "दिखाइए": "dikhao", "दिखा": "dikha", "बताओ": "batao",
    "मुझे": "mujhe", "का": "ka", "की": "ki", "को": "ko", "में": "mein", "है": "hai", "हैं": "hain",
    "वाला": "wala", "वाली": "wali", "वाले": "wale", "कोई": "koi", "कुछ": "kuch", "भाई": "bhai",
    "प्लीज़": "please", "प्लीज": "please", "ज़रा": "zara", "जरा": "zara", "और": "aur",
}

# Hindi number words in script (Romanized ones are ambiguous: "do", "teen").
_HINDI_NUMBERS: dict[str, str] = {
    "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "पाँच": "5", "छह": "6", "छः": "6",
    "सात": "7", "आठ": "8", "नौ": "9", "दस": "10", "बीस": "20", "पच्चीस": "25", "तीस": "30",
    "चालीस": "40", "पचास": "50", "साठ": "60", "सत्तर": "70", "पचहत्तर": "75", "अस्सी": "80",
    "नब्बे": "90", "सौ": "100",
}

# ---------------------------------------------------------------------------
# Telugu
# ---------------------------------------------------------------------------

_TELUGU: dict[str, str] = {
    # Price: Romanized, read in context by the Telugu rules
    "తక్కువ": "takkuva", "ఎక్కువ": "ekkuva", "ధర": "dhara", "ధరలో": "dhara", "రేటు": "dhara",
    "చౌక": "chauka", "చౌకైన": "chauka", "ఖరీదైన": "khareedaina", "ఖరీదు": "khareedaina",
    "లోపు": "lopu", "లోపల": "lopu", "కంటే": "kante", "బడ్జెట్": "budget",
    "వేలు": "thousand", "వేల": "thousand", "వెయ్యి": "thousand", "వేయి": "thousand",
    "లక్ష": "lakh", "లక్షలు": "lakh", "లక్షల": "lakh",
    # Quality
    "మంచి": "manchi", "బెస్ట్": "best", "బాగున్న": "manchi",
    # Things
    "ఫోన్": "phone", "ఫోను": "phone", "మొబైల్": "mobile", "స్మార్ట్‌ఫోన్": "smartphone",
    "కెమెరా": "camera", "బ్యాటరీ": "battery", "డిస్ప్లే": "display", "స్క్రీన్": "screen",
    "స్టోరేజ్": "storage", "జీబీ": "gb", "టీబీ": "tb", "స్టాక్": "stock", "రంగు": "colour",
    # Colours
    "నలుపు": "black", "నల్ల": "black", "నల్లని": "black",
    "నీలం": "blue", "నీలి": "blue", "నీలిరంగు": "blue",
    "తెలుపు": "white", "తెల్ల": "white", "తెల్లని": "white",
    "గులాబీ": "pink", "గులాబి": "pink", "పింక్": "pink",
    "ఎరుపు": "red", "ఎర్ర": "red", "ఆకుపచ్చ": "green", "పచ్చ": "green",
    "వెండి": "silver", "సిల్వర్": "silver", "బంగారు": "gold", "నారింజ": "orange", "ఆరెంజ్": "orange",
    # Brands and model words
    "ఐఫోన్": "iphone", "ఆపిల్": "apple", "యాపిల్": "apple",
    "సామ్‌సంగ్": "samsung", "శాంసంగ్": "samsung", "సాంసంగ్": "samsung", "గెలాక్సీ": "galaxy",
    "వన్‌ప్లస్": "oneplus", "గూగుల్": "google", "పిక్సెల్": "pixel", "షావోమీ": "xiaomi", "రెడ్మీ": "redmi",
    "ప్రో": "pro", "మ్యాక్స్": "max", "అల్ట్రా": "ultra", "ప్లస్": "plus", "మినీ": "mini",
    # Filler: Romanized, then dropped
    "కావాలి": "kavali", "చూపించు": "chupinchu", "చూపించండి": "chupinchu", "చూపండి": "chupinchu",
    "నాకు": "naaku", "ఏది": "edi", "ఏదైనా": "edaina", "దయచేసి": "please", "అన్నా": "anna", "ఇవ్వు": "ivvu",
}

_TELUGU_NUMBERS: dict[str, str] = {
    "ఒక": "1", "ఒకటి": "1", "రెండు": "2", "మూడు": "3", "నాలుగు": "4", "ఐదు": "5", "ఆరు": "6",
    "ఏడు": "7", "ఎనిమిది": "8", "తొమ్మిది": "9", "పది": "10", "ఇరవై": "20", "పాతిక": "25",
    "ముప్పై": "30", "నలభై": "40", "యాభై": "50", "అరవై": "60", "డెబ్బై": "70", "ఎనభై": "80",
    "తొంభై": "90", "వంద": "100",
}

# Telugu joins little words onto the end of a word: "వేలలోపు" is "వేల" +
# "లోపు" (under ... thousand), "రంగులో" is "రంగు" + "లో" (in colour).
# A word not found whole is tried as a known word plus one of these.
TELUGU_SUFFIXES: dict[str, str] = {
    fold("లోపు"): "lopu", fold("లోపల"): "lopu", fold("కంటే"): "kante", fold("లో"): "", fold("కు"): "", fold("ని"): "",
}

# ---------------------------------------------------------------------------
# Romanized colours (Hinglish and Telugu), applied after the phrase rules
# ---------------------------------------------------------------------------

ROMAN_COLOURS: dict[str, str] = {
    # Hinglish
    "kala": "black", "kaala": "black", "kali": "black", "kaali": "black", "kale": "black",
    "neela": "blue", "neeli": "blue", "nila": "blue", "neele": "blue",
    "safed": "white", "safaid": "white", "sufaid": "white", "safeed": "white",
    "gulabi": "pink", "laal": "red", "lal": "red", "hara": "green", "hari": "green",
    "sunehra": "gold", "sunhera": "gold", "narangi": "orange",
    # Telugu
    "nalupu": "black", "nalla": "black", "nallani": "black",
    "neelam": "blue",
    "telupu": "white", "tella": "white", "tellani": "white",
    "erupu": "red", "erra": "red", "pachcha": "green", "aakupachcha": "green",
    "vendi": "silver", "bangaru": "gold",
}

# ---------------------------------------------------------------------------
# Filler: words that add nothing to a shopping search
# ---------------------------------------------------------------------------

FILLER: set[str] = {
    # Hinglish
    "chahiye", "chaiye", "chahie", "dikhao", "dikha", "dikhaiye", "dikhana", "batao", "bata",
    "wala", "wali", "wale", "ka", "ki", "ke", "ko", "mein", "mujhe", "hai", "hain", "kaunsa",
    "kaunsi", "koi", "kuch", "bhai", "yaar", "sabse", "zara", "jara", "aur", "acche",
    # Price words left over once the phrase rules have read them ("daam", "dhara": price)
    "daam", "keemat", "kam", "se", "andar", "neeche", "niche", "tak", "dhara",
    # Quality words left on their own ("accha phone" is just "phone")
    "accha", "acha", "achha", "acchi", "achhi", "achi", "badhiya", "badiya", "mast", "zabardast", "manchi",
    # Telugu
    "kavali", "kaavali", "chupinchu", "choopinchu", "chupinchandi", "naaku", "naku", "edi", "edaina",
    "emaina", "anna", "ivvu", "dayachesi", "rangu",
    # Tamil and Kannada (kept from before)
    "venum", "beku", "beka", "enaku", "nanage",
    # Everyone
    "please", "pls", "plz",
}

SCRIPT_WORDS: dict[str, str] = _folded(_HINDI) | _folded(_TELUGU)
SCRIPT_NUMBERS: dict[str, str] = _folded(_HINDI_NUMBERS) | _folded(_TELUGU_NUMBERS)

# Words a number word must come before to be read as a number
# ("पचास हज़ार" is 50 thousand; "एक अच्छा फोन" is just "a good phone").
NUMBER_MULTIPLIERS: set[str] = {"hazaar", "thousand", "lakh", "crore", "k", "gb", "tb"}

# Devanagari, Telugu (and other Indian) digits: "५०" -> "50", "౫౦" -> "50"
def to_ascii_digits(text: str) -> str:
    return "".join(str(unicodedata.digit(ch)) if ch.isdigit() and not ch.isascii() else ch for ch in text)


def is_indic(word: str) -> bool:
    """Any letter from an Indian script (Devanagari to Malayalam)."""
    return any("\u0900" <= ch <= "\u0d7f" for ch in word)
