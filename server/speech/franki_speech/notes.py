"""What a note's Notes field may say, shared by the MCP's lint and Read & Listen's note queue."""

import re

# A meaning besides the one glossed ("Also means \"to cough\"", "can also mean").
_OTHER_SENSE = re.compile(
    r"\b(?:also\s+means?|also\s+meaning|can\s+(?:also\s+)?mean|another\s+meaning|other\s+meanings?)\b",
    re.IGNORECASE,
)
# "In theology it means a person of the Trinity", "medically it means ...", "sometimes means childish".
_SENSE_WHERE = re.compile(
    r"\b(?:in\s+(?:(?:a|the)\s+)?\w+,?\s+it|medically,?\s+it|sometimes)\s+means\b", re.IGNORECASE
)
# Where Meaning is a definition (the English deck), a sentence that goes on defining the word: "Also a
# noun: a contemporary.", "Also the amount lost by leakage."
_ALSO_DEFINED = re.compile(r"(?:^|[.;]\s+|\n\s*)Also\s+(?:(?:a|an|the)\s|as\s+a\s+(?:noun|verb)\b)")
# "Also: to invest (money)", "Also slang: to party hard": what follows, to the end of its sentence.
_ALSO = re.compile(r"\balso(?:\s+slang)?\s*:\s*([^.\n]*)", re.IGNORECASE)
# "Also a verb: å ape etter", "also the noun fly, meaning airplane".
_OTHER_PART = re.compile(
    r"\balso\s+(?:an?|the)\s+(?:\w+\s+)?(?:noun|verb|adjective|adverb)\b([^.\n]*)", re.IGNORECASE
)
# "Literally: fart.", "Literally means excrement". One in quotes is a reading of the word's parts.
_LITERALLY = re.compile(r"\bliterally(?:\s*:|\s+means\b)\s*(?![\s\"'“‘])", re.IGNORECASE)
_BRACKET = re.compile(r"\([^)]*\)?")
_GLOSSED = re.compile(r"=|\bmeans?\b", re.IGNORECASE)


def _words(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.casefold()))


def _is_english_gloss(text: str, entry: str) -> bool:
    """Whether what follows "Also:" is a meaning ("hull (of a ship)") and not a phrase in the word's
    own language ("como siempre (as always)"), which is what Notes is for. A phrase shares a word with
    the entry, is glossed ("X = ...", "X means ...") or isn't in Latin letters; an example in brackets
    after a meaning ("trick (un bon truc)") doesn't make it one."""
    text = _BRACKET.sub(" ", text).strip()
    first = re.search(r"[^\W\d_]", text)
    if first is None or first.group() > "\u024f":
        return False
    return not _GLOSSED.search(text) and not _words(text) & _words(entry)


def names_other_sense(notes: str, entry: str, *, definition: bool = False) -> bool:
    """Whether `notes` (plain text) gives `entry` a second meaning. Notes sits below the answer, so a
    meaning written there reads as usage and can't be marked as missed: it belongs in Meaning."""
    if _OTHER_SENSE.search(notes) or _SENSE_WHERE.search(notes):
        return True
    if definition and _ALSO_DEFINED.search(notes):
        return True
    if any(_is_english_gloss(found.group(1), entry) for found in _ALSO.finditer(notes)):
        return True
    # A phrase's literal reading explains its words; a single word's is another meaning of it.
    if not re.search(r"\s", entry.strip()) and _LITERALLY.search(notes):
        return True
    # The same word as another part of speech. A related word (mangle: "en mangel") is usage.
    same = re.compile(rf"(?<!\w){re.escape(entry.strip())}(?!\w)", re.IGNORECASE)
    return any(same.search(found.group(1)) for found in _OTHER_PART.finditer(notes))
