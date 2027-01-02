"""What a learner said, when a phone's speech recognition wrote down something else.

Claude works out which word was meant (the corrections in situations.py and unit_cards.py). Told only
that the phone mishears, it took ทราย (sand), which is what the phone wrote for ใส่ ("put it in"), as
ไม่ใส่ ("don't"): the answer it expected, with the opposite meaning, shown as what the learner said. So
the prompt says to go by the sound and add nothing (`BY_SOUND`), and code catches the case that does the
most harm, a yes turned into a no (`adds_a_no`).
"""

import re

from pythainlp.tokenize import word_tokenize

from franki_reader import japanese
from franki_reader.languages import Code

BY_SOUND = (
    "When a word makes no sense there, they said one that sounds like it, about as long and in the same"
    " place. Choose it by its sound, not by the answer you expected, and never put in a word the phone"
    " wrote nothing for, least of all one that turns a yes into a no: where it wrote ทราย in answer to"
    " whether to put chili in, they said ใส่, which sounds like it, and not ไม่ใส่. What a phone mixes up"
    " most is a tone or how long a vowel is, so try a word that differs only in that first: where it wrote"
    " แต่ยากไป (but difficult) after whether they had been somewhere, they said แต่อยากไป (but I want to"
    " go), and not แต่ไกลไป (but too far)."
)

# The words that make a sentence a no, in each language with a course.
_NO: dict[Code, str] = {
    "th": r"ไม่",
    "es": r"\b(?:no|ni|nunca|tampoco|sin)\b",
    "de": r"\b(?:nicht|nein|nie|kein\w*|ohne)\b",
    "fr": r"\b(?:ne|n|non|pas|jamais|sans)\b",
    "ru": r"\b(?:не|нет|ни|никогда|без)\b",
    "el": r"\b(?:δεν|δε|μην|μη|όχι|ποτέ|χωρίς)\b",
    "pl": r"\b(?:nie|nigdy|bez)\b",
    "nb": r"\b(?:ikke|nei|aldri|uten)\b",
    "ja": r"いいえ|いや|ない|なく|なかった|ません",
}
_WORD = re.compile(r"[^\W_]+")


def _words(language: Code, text: str) -> int:
    if language == "th":
        return sum(1 for w in word_tokenize(text, engine="newmm") if _WORD.search(w))
    return len(japanese.words(text) if language == "ja" else _WORD.findall(text))


def adds_a_no(language: Code, wrote: str, heard: str) -> bool:
    """Whether `heard`, Claude's reading of what the phone `wrote`, has a "no" in it that the phone
    wrote no word for. One in place of a word it did write (ใหม่ for ไม่) is a mishearing like any other."""
    pattern = _NO.get(language)
    if pattern is None:
        return False
    before, after = (len(re.findall(pattern, t.casefold())) for t in (wrote, heard))
    return after > before and _words(language, heard) > _words(language, wrote)
