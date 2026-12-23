import unicodedata


def search_key(value: str) -> str:
    """Search key of a name: NFC normalization, trimming and case folding.

    NFC first: macOS input and copy-paste produce decomposed umlauts that look identical.
    casefold() deliberately maps "sharp s" to "ss", so "Maße" and "Masse" match.
    Shared by tags.name_key and recipes.name_key (design D4, ADR-12).
    """
    return unicodedata.normalize("NFC", value).strip().casefold()