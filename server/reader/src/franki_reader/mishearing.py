"""What a learner said, when a phone's speech recognition wrote down something else.

Claude works out which word was meant (the corrections in situations.py and unit_cards.py). Told only
that the phone mishears, it took ทราย (sand), which is what the phone wrote for ใส่ ("put it in"), as
ไม่ใส่ ("don't"): the answer it expected, with the opposite meaning, shown as what the learner said. So
the prompt says to go by the sound and add nothing (`BY_SOUND`), and code catches the case that does the
most harm, a yes turned into a no (`adds_a_no`).
"""

import re
import unicodedata
from difflib import SequenceMatcher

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
    " go), and not แต่ไกลไป (but too far). Next, try one that differs only in the sound it starts with, and"
    " go by the words beside it: where it wrote คุณชอบปลาว่างไหม, they said คุณชอบปลาย่างไหม (do you like"
    " grilled fish), because ว่าง (free) says nothing about a fish and ย่าง (grilled) does. A word that makes"
    " no sense was still said as something, so look for that before you leave it out."
)

PHONE_SPELLS = (
    "How a spoken line is spelled, its accent marks and punctuation included, is the phone's choice and"
    " nothing the learner said. Where two spellings sound the same (si and sí, el and él, que and qué in"
    " Spanish), don't correct it, count it against them or mention it. An accent that moves the stress"
    " (hablo and habló) can be heard, so that one is theirs."
)

# Words said exactly alike and written two ways, each under the spelling they're compared by.
_SAME_SOUND: dict[Code, tuple[str, ...]] = {
    "es": (
        "si sí", "el él", "tu tú", "mi mí", "te té", "de dé", "se sé", "mas más", "que qué",
        "quien quién", "quienes quiénes", "como cómo", "donde dónde", "adonde adónde",
        "cuando cuándo", "cual cuál", "cuales cuáles", "cuanto cuánto", "cuanta cuánta",
        "cuantos cuántos", "cuantas cuántas", "aun aún", "solo sólo", "este éste",
    ),
    "fr": ("a à", "ou où", "la là", "du dû", "sur sûr"),
    "de": ("das dass",),
    "ru": (),  # ё is folded below
    "el": ("που πού", "πως πώς"),
}  # fmt: skip


def only_spelled(language: Code, said: str, corrected: str) -> bool:
    """Whether all a correction to a spoken line changed is what the phone chose when writing it down:
    punctuation, capitals, or the spelling of a word that sounds the same, a word said twice aside."""
    if language not in _SAME_SOUND:
        return False
    alike = {w: pair.split()[0] for pair in _SAME_SOUND[language] for w in pair.split()[1:]}

    def fold(text: str) -> str:
        words = _bare(unicodedata.normalize("NFC", text), " ").split()
        if language == "ru":
            words = [w.replace("ё", "е") for w in words]
        return " ".join(alike.get(w, w) for w in words)

    a, b = fold(said), fold(corrected)
    return a == b or only_stumbled(language, a, b)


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


# Written without spaces, so a word's edges don't show.
_JOINED: frozenset[Code] = frozenset({"th", "ja"})
# The sounds made while thinking, as src/reader/hesitation.ts has them for the app: one sound, whole.
_THINKING = re.compile(
    r"[ue]+[hr]*m+|[ue]+h+m*|e+r+m*|a+h+m*|h+m+|m+h*m+|e+u+h*|[äöø]+h*m*|e{3,}|y{2,}|э+м*|м{2,}|хм+|[εέ]+μ+|χμ+"
    r"|(?:อ่+า+|เอ่+อ+|เอ้+อ+|อื+ม+|ฮึ+ม+|え[えーっ]*と[ーぉお]*|う[ーう]+ん[ーん]*|んー+)+"
)
# Some of those are words: German "he" and "around", Norwegian "is", French "had".
_WORDS: dict[Code, frozenset[str]] = {
    "de": frozenset({"er", "um"}),
    "nb": frozenset({"er", "um"}),
    "fr": frozenset({"eu"}),
}


def _pieces(language: Code, text: str) -> list[str]:
    """What was said, to compare: its words, or its letters in a language written without spaces."""
    bare = _bare(text, "" if language in _JOINED else " ")
    return list(bare) if language in _JOINED else bare.split()


def _stumble(language: Code, said: list[str], start: int, end: int) -> bool:
    """Whether `said[start:end]` is thinking sounds, or says what's right beside it a second time."""
    gone, size = said[start:end], end - start
    joined = language in _JOINED
    sounds = ["".join(gone)] if joined else gone
    if all(_THINKING.fullmatch(s) and s not in _WORDS.get(language, ()) for s in sounds):
        return True
    return (not joined or size > 1) and gone in (
        said[end : end + size],
        said[max(0, start - size) : start],
    )


def only_stumbled(language: Code, said: str, corrected: str) -> bool:
    """Whether all a correction did was take out a word said twice, or a sound made while thinking: how
    people talk, and no mistake."""
    a, b = _pieces(language, said), _pieces(language, corrected)
    changes = [
        (tag, i, j)
        for tag, i, j, _, _ in SequenceMatcher(None, a, b, autojunk=False).get_opcodes()
        if tag != "equal"
    ]
    return bool(b and changes) and all(
        tag == "delete" and _stumble(language, a, i, j) for tag, i, j in changes
    )


def only_misheard(
    language: Code, said: str, corrected: str, misheard: list[dict[str, str]]
) -> bool:
    """Whether a line is as it was corrected once each word the phone wrote down wrong is put right, a word
    said twice aside."""
    for m in misheard:
        said = said.replace(m["wrote"], m["said"], 1)
    return bool(misheard) and (
        _bare(said) == _bare(corrected) or only_stumbled(language, said, corrected)
    )


def _bare(text: str, gap: str = "") -> str:
    """`text` without its punctuation, in small letters. Not `\\W`, which would take a Thai vowel or tone mark too."""
    return re.sub(r"[\s.,!?¡¿;:…。、！？\"“”‘()-]+", gap, text).casefold()
