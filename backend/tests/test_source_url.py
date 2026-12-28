"""The address rule of a recipe source (design D2): one rule for every input."""

import pytest
from pydantic_core import PydanticCustomError

from app.schemas.source_url import normalize_source_url


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        # Scenario "Missing scheme is added" (recipe-api spec)
        (" www.example.com/soup ", "https://www.example.com/soup"),
        ("example.com", "https://example.com"),
        ("example.com:8443/soup", "https://example.com:8443/soup"),
        # Scenario "Complete addresses stay as they are" (recipe-api spec)
        ("http://192.168.1.5:8080/soup", "http://192.168.1.5:8080/soup"),
        ("HTTPS://Example.com/Soup", "HTTPS://Example.com/Soup"),
        ("https://k\u00e4se.example.de/rezept", "https://k\u00e4se.example.de/rezept"),
    ],
)
def test_missing_scheme_is_added_and_complete_addresses_stay(value, expected):
    assert normalize_source_url(value) == expected


@pytest.mark.parametrize("value", [None, "", "   "])
def test_missing_or_empty_becomes_none(value):
    assert normalize_source_url(value) is None


@pytest.mark.parametrize(
    "value",
    [
        # Scenario "Other text is rejected" (recipe-api spec)
        "Omas Kochbuch, Seite 12",
        "Kochbuch",
        "S.12",
        "Soup https://www.example.com/soup",
        "https://",
        "https://localhost/soup",
        "https://example.com:99999/soup",
        # Scenario "Unsafe addresses are rejected" (recipe-api spec)
        "javascript:alert(1)",
        "JavaScript://example.com/%0aalert(1)",
        "data:text/html,<b>x</b>",
        "mailto:anna@example.com",
        "ftp://example.com/soup",
        "https://example.com@evil.example",
        "https://example.com\\@evil.example",
        # Non-ASCII digits are not digits in an address (review R1).
        "example.com:\u00b2",
        "1.2.3.\u00b2",
        "https://example.com:\u0661\u0662\u0663/x",
    ],
)
def test_text_that_is_no_web_address_is_rejected(value):
    with pytest.raises(PydanticCustomError) as error:
        normalize_source_url(value)
    assert error.value.message() == (
        "This is not a web address. Enter only the address, for example www.example.com/soup."
    )