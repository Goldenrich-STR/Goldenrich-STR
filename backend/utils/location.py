"""How a property's location is shown: short area for everyone, street address after booking."""
import json
import re
from pathlib import Path

_DATA = Path(__file__).resolve().parent.parent / "data" / "maharashtra_places.json"
_MARATHI = json.loads(_DATA.read_text(encoding="utf-8"))
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")

# Lower-cased spellings seen in listings -> the name we show.
_SPELLINGS = {
    "maharastra": "Maharashtra",
    "maharashtrashtra": "Maharashtra",
    "महाराष्ट्र": "Maharashtra",
    "lonvala": "Lonavala",
    "lonavla": "Lonavala",
    "panchagani": "Panchgani",
    "raigarh(mh)": "Raigad",
    "अलीबाग": "Alibaug",
    "अलिबाग": "Alibaug",
    "alibag": "Alibaug",
    "पांचगणी": "Panchgani",
    "पाचगणी": "Panchgani",
    "वेल्हे": "Velhe",
    "अंजनेरी": "Anjaneri",
    "नारायणपूर": "Narayanpur",
    "छत्रपती संभाजीनगर": "Chhatrapati Sambhajinagar",
    "धाराशिव": "Dharashiv",
    "अहिल्यानगर": "Ahilyanagar",
}

# Places guests know by name, which sit inside a larger district.
_KNOWN_PLACES = (
    "Lonavala", "Lonavla", "Lonvala", "Khandala", "Mahabaleshwar", "Panchgani", "Panchagani",
    "Igatpuri", "Trimbakeshwar", "Bhandardara", "Kamshet", "Karjat", "Alibag", "Alibaug", "Malavli",
    "Mulshi", "Lavasa", "Matheran", "Dapoli", "Talegaon", "Latifwadi", "Anjaneri", "Shirdi", "Kashid",
)


def clean_name(value) -> str:
    text = " ".join(str(value or "").split()).strip(" ,")
    name = re.sub(r"\s+(जिल्हा|तालुका)$", "", text)
    known = _SPELLINGS.get(name.lower()) or _MARATHI.get(name)
    if known:
        return known
    return text.title() if text.islower() or text.isupper() else text


def english_address(address):
    """Swap the Marathi parts of a comma separated address for English; keep the rest."""
    if not address or not _DEVANAGARI.search(address):
        return address
    parts = []
    for part in address.split(","):
        part = part.strip()
        pin = re.search(r"\s*\b\d{6}$", part)
        name = part[: pin.start()] if pin else part
        if _DEVANAGARI.search(name):
            part = clean_name(name) + (f" {pin.group().strip()}" if pin else "")
        parts.append(part)
    return ", ".join(parts)


def find_locality(address, city) -> str:
    for place in _KNOWN_PLACES:
        if re.search(rf"\b{place}\b", str(address or ""), re.IGNORECASE):
            name = clean_name(place)
            return "" if name.lower() == clean_name(city).lower() else name
    return ""


def present_location(prop: dict, *, unlocked: bool) -> dict:
    """Clean city/state, add `locality`, and blank the street address unless unlocked."""
    prop["locality"] = find_locality(prop.get("address"), prop.get("city"))
    prop["city"] = clean_name(prop.get("city"))
    prop["state"] = clean_name(prop.get("state"))
    if unlocked:
        prop["address"] = english_address(prop.get("address"))
    else:
        prop["address"] = ""
    return prop
