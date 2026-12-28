"""The address rule of a recipe source (design D2): one rule for every input."""

import re

from pydantic_core import PydanticCustomError

# The one error text of this rule; a PydanticCustomError keeps it exact,
# because a ValueError would put "Value error, " in front of it.
SOURCE_URL_ERROR = (
    "source_url_not_a_web_address",
    "This is not a web address. Enter only the address, for example www.example.com/soup.",
)

_COMPLETE_SCHEME = re.compile(r"^https?://", re.IGNORECASE)
# Whitespace and control characters never belong into an address (design D2).
_FORBIDDEN = re.compile(r"[\s\x00-\x1f\x7f]")
_BEFORE_PATH = re.compile(r"[/?#]")


def _is_ipv4(host: str) -> bool:
    groups = host.split(".")
    return len(groups) == 4 and all(
        group.isascii() and group.isdigit() and len(group) <= 3 and int(group) <= 255
        for group in groups
    )


def _is_domain(host: str) -> bool:
    """At least two labels of letters, digits and hyphens; the last is not only digits."""
    labels = host.split(".")
    if len(labels) < 2:
        return False
    # A label of digits (any digit, not only ASCII) is not a name, so a last
    # label of digits fails here; "1.2.3.\u00b2" must not become a domain.
    return all(label and all(ch.isalnum() or ch == "-" for ch in label) for label in labels) and (
        not labels[-1].isdigit()
    )


def _is_web_address(text: str) -> bool:
    if _FORBIDDEN.search(text):
        return False
    scheme, separator, rest = text.partition("://")
    if not separator or scheme.lower() not in ("http", "https"):
        return False
    # Browsers read a backslash as a slash, and a user name changes the host
    # the address leads to (design D2).
    authority = _BEFORE_PATH.split(rest, maxsplit=1)[0]
    if "@" in authority or "\\" in authority:
        return False
    host, colon, port = authority.partition(":")
    if colon and (not (port.isascii() and port.isdigit()) or not 1 <= int(port) <= 65535):
        return False
    return _is_ipv4(host) or _is_domain(host)


def normalize_source_url(value: str | None) -> str | None:
    """Trim, complete a missing `https://` and check the result; None when empty.

    `javascript:alert(1)` becomes `https://javascript:alert(1)` and fails the
    check, so no list of forbidden schemes is needed (design D2).
    """
    if value is None:
        return None
    if not isinstance(value, str):
        raise PydanticCustomError(*SOURCE_URL_ERROR)
    text = value.strip()
    if text == "":
        return None
    if not _COMPLETE_SCHEME.match(text):
        text = "https://" + text
    if not _is_web_address(text):
        raise PydanticCustomError(*SOURCE_URL_ERROR)
    return text