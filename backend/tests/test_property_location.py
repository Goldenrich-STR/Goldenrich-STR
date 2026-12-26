from models.property import PropertyUpdate
from utils.location import clean_name, english_address, present_location


def test_full_address_is_hidden_until_unlocked():
    prop = {"address": "B12E, Diwale Rd, Narayanpur", "city": "Pune", "state": "Maharashtra"}
    present_location(prop, unlocked=False)
    assert prop["address"] == ""
    assert (prop["city"], prop["state"]) == ("Pune", "Maharashtra")


def test_full_address_is_kept_when_unlocked():
    prop = {"address": "B12E, Diwale Rd", "city": "Pune", "state": "Maharashtra"}
    present_location(prop, unlocked=True)
    assert prop["address"] == "B12E, Diwale Rd"


def test_old_spellings_are_cleaned():
    for city, state, expected in [
        ("Nashik ", "Maharashtra ", ("Nashik", "Maharashtra")),
        ("lonvala ", "Maharastra", ("Lonavala", "Maharashtra")),
        ("PUNE", "Maharashtrashtra", ("Pune", "Maharashtra")),
        ("Raigarh(MH)", "Maharashtra", ("Raigad", "Maharashtra")),
        ("अलीबाग", "महाराष्ट्र", ("Alibaug", "Maharashtra")),
    ]:
        prop = {"city": city, "state": state}
        present_location(prop, unlocked=False)
        assert (prop["city"], prop["state"]) == expected


def test_known_place_is_picked_from_address():
    prop = {"address": "Plot 13, Valvan, Lonavala, Maharashtra 410401", "city": "Pune"}
    present_location(prop, unlocked=False)
    assert prop["locality"] == "Lonavala"


def test_no_locality_when_same_as_city_or_unknown():
    for address, city in [("Igatpuri", "Igatpuri"), ("Lane 5, Koregaon Park", "Pune"), (None, "Nashik")]:
        prop = {"address": address, "city": city}
        present_location(prop, unlocked=False)
        assert prop["locality"] == ""


def test_marathi_names_become_english():
    for marathi, english in [
        ("लोणावळा", "Lonavala"), ("महाबळेश्वर", "Mahabaleshwar"), ("पांचगणी", "Panchgani"),
        ("इगतपुरी", "Igatpuri"), ("वेल्हे", "Velhe"), ("अंजनेरी", "Anjaneri"),
        ("छत्रपती संभाजीनगर", "Chhatrapati Sambhajinagar"), ("नाशिक जिल्हा", "Nashik"),
    ]:
        assert clean_name(marathi) == english, marathi


def test_marathi_parts_of_an_address_become_english():
    assert english_address("Plot 13, लोणावळा, पुणे 410401") == "Plot 13, Lonavala, Pune 410401"


def test_unknown_marathi_is_left_alone():
    assert clean_name("अबकडई नगर") == "अबकडई नगर"
    assert english_address(None) is None


def test_saving_a_property_stores_english_names():
    update = PropertyUpdate(city="लोणावळा", state="महाराष्ट्र", address="वेल्हे, पुणे")
    assert (update.city, update.state, update.address) == ("Lonavala", "Maharashtra", "Velhe, Pune")
