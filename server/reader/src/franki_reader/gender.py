"""Who is a man and who is a woman in a text (docs/read-and-listen/architecture.md, Audio).

The model says which of A and B is a man or a woman (`genders`), and each is read in a voice of
that gender (`voice_for`). The model is asked to write every line to fit its speaker, and in Thai,
where the speaker's gender shows in a word on nearly every line (ครับ, ค่ะ), code checks it
(`gender_problems`) and a text that doesn't fit is sent back. The other languages mark gender in
verb endings and adjectives, which can't be checked reliably here, so they rest on the prompt.
"""

import re
from collections.abc import Mapping, Sequence

from franki_reader.languages import VOICE_SLOTS, Code, Gender

GENDERS: tuple[Gender, ...] = ("male", "female")

# A revision message names this many lines; the rest are counted.
MAX_PROBLEMS = 4


def full_voices(voices: Mapping[str, str]) -> dict[str, str]:
    """Every voice slot filled: a second voice a language doesn't have is the first of its gender,
    so two men in Thai (which has one man's voice) are both Niwat."""
    full = {slot: voices[slot] for slot in VOICE_SLOTS if voices.get(slot)}
    full.setdefault("male2", full["male"])
    full.setdefault("female2", full["female"])
    return {slot: full[slot] for slot in VOICE_SLOTS}


def voice_for(speaker: str, genders: Mapping[str, str], voices: Mapping[str, str]) -> str:
    """The voice a speaker is read in. `voices` has every slot (`full_voices`).

    A is the first speaker and uses their gender's first voice; B does too, unless A is the same
    gender, when B uses the second. The narrator of a story is read in the man's voice. A text
    written before genders were recorded has none: A is a man and B a woman, as it was recorded.
    """
    if not genders:
        genders = {"A": "male", "B": "female"}
    gender = genders.get(speaker)
    if speaker not in ("A", "B") or gender not in GENDERS:
        return voices["male"]
    same_as_a = speaker == "B" and genders.get("A") == gender
    return voices[f"{gender}2" if same_as_a else gender]


# The words that give a Thai speaker's gender away. ฉัน isn't here: men say it too. A man's ผม is a
# whole word only, since ผม is also "hair" and starts other words. คะ is matched as the end of a
# word, as it follows a question's last word (ไหมคะ) but also starts คะแนน, "score".
_MALE = "a man's"
_FEMALE = "a woman's"
_SPLIT = re.compile(r"[|\s]+")
_PUNCTUATION = ".,!?…;:\"'“”‘’()-"


def _thai_markers(text: str) -> dict[Gender, list[str]]:
    found: dict[Gender, list[str]] = {"male": [], "female": []}
    for token in _SPLIT.split(text.replace("*", "").replace("~", "")):
        token = token.strip(_PUNCTUATION)
        if not token:
            continue
        if "ครับ" in token:
            found["male"].append("ครับ")
        elif token == "ผม" or token == "กระผม":
            found["male"].append(token)
        if "ค่ะ" in token:
            found["female"].append("ค่ะ")
        elif token.endswith("คะ"):
            found["female"].append("คะ")
        elif "ดิฉัน" in token:
            found["female"].append("ดิฉัน")
    return found


def gender_problems(
    language: Code, lines: Sequence[tuple[str, str]], genders: Mapping[str, str]
) -> list[str]:
    """What's wrong with who says what, as sentences for the revision message. `lines` are
    (speaker, text as the model wrote it). Only Thai is checked; see the module's docstring."""
    if language != "th":
        return []
    problems = []
    for who in ("A", "B"):
        gender = genders.get(who)
        if gender not in GENDERS:
            continue
        other: Gender = "female" if gender == "male" else "male"
        for speaker, text in lines:
            if speaker != who:
                continue
            if wrong := _thai_markers(text)[other]:
                problems.append(
                    f"Speaker {who} is {'a man' if gender == 'male' else 'a woman'}, but says "
                    f"{wrong[0]}, which is {_FEMALE if other == 'female' else _MALE} word, in: "
                    f"{text}. Rewrite the line for {'a man' if gender == 'male' else 'a woman'}, "
                    f'or change who {who} is in "genders" and fix all of {who}\'s lines to match.'
                )
    if len(problems) > MAX_PROBLEMS:
        extra = len(problems) - MAX_PROBLEMS
        problems = [*problems[:MAX_PROBLEMS], f"{extra} more lines have the same problem."]
    return problems


def polite_i_problems(language: Code, said: Sequence[tuple[str, str, str]]) -> list[str]:
    """A Thai man who ends a line politely with ครับ says ผม for "I", not ฉัน: men do say ฉัน, but
    with friends, not in the same line as ครับ. `said` is (who, their gender, the line or quotation
    as the model wrote it). Only sent back for a rewrite, never a reason to drop a draft, since it
    isn't the other gender's word (`gender_problems`). Only Thai is checked."""
    if language != "th":
        return []
    problems = []
    for who, gender, text in said:
        if gender != "male":
            continue
        tokens = [
            t.strip(_PUNCTUATION) for t in _SPLIT.split(text.replace("*", "").replace("~", ""))
        ]
        if "ฉัน" in tokens and any("ครับ" in t for t in tokens):
            problems.append(
                f"{who} is a man and ends with ครับ, so he says ผม, not ฉัน, in: {text}. "
                "Rewrite it with ผม."
            )
    if len(problems) > MAX_PROBLEMS:
        extra = len(problems) - MAX_PROBLEMS
        problems = [*problems[:MAX_PROBLEMS], f"{extra} more lines have the same problem."]
    return problems


# The particles after which a woman's polite word is the high คะ, never the falling ค่ะ: a question
# (ไหม, หรือเปล่า, เหรอ) and the softeners นะ, สิ and ล่ะ. นะค่ะ and ไปสิค่ะ are misspellings a Thai
# reader notices at once, and texts kept making them. Only the particles are listed, not question
# words: ไม่มีอะไรค่ะ ("nothing") is a statement. Matched by the model's words (`|`), so a word
# that only ends like one (ชนะ, "to win") isn't taken for นะ.
_BEFORE_KHA = frozenset({"นะ", "สิ", "ซิ", "ล่ะ", "เหรอ", "หรอ", "ไหม", "มั้ย", "หรือเปล่า", "หรือยัง"})


def kha_problems(language: Code, lines: Sequence[str]) -> list[str]:
    """Lines where a woman says ค่ะ where Thai uses คะ: after a question or นะ, สิ or ล่ะ, or before a
    question mark. Only sent back for a rewrite, like `polite_i_problems`. `lines` are the lines as
    the model wrote them, so narration and quotations are both read. Only Thai is checked."""
    if language != "th":
        return []
    problems = []
    for text in lines:
        raw = [t for t in _SPLIT.split(text.replace("*", "").replace("~", "")) if t]
        words = [t.strip(_PUNCTUATION + "«»") for t in raw]
        for i, (word, as_written) in enumerate(zip(words, raw)):
            if not word.endswith("ค่ะ"):
                continue
            before = word[: -len("ค่ะ")] or (words[i - 1] if i else "")
            if before in _BEFORE_KHA or as_written.rstrip("»”\"'").endswith("?"):
                problems.append(
                    f"{word if word != 'ค่ะ' else before + 'ค่ะ'} should end in คะ, not ค่ะ: after a "
                    f"question or นะ, สิ or ล่ะ a woman says คะ, in: {text}. Rewrite it with คะ."
                )
                break
    if len(problems) > MAX_PROBLEMS:
        extra = len(problems) - MAX_PROBLEMS
        problems = [*problems[:MAX_PROBLEMS], f"{extra} more lines have the same problem."]
    return problems


def wrong_gender_words(language: Code, text: str, gender: str) -> list[str]:
    """The words in one line that belong to the other gender in Thai, for a speaker of `gender`
    (empty for another language, which isn't checked, or when the line fits)."""
    if language != "th" or gender not in GENDERS:
        return []
    other: Gender = "female" if gender == "male" else "male"
    return _thai_markers(text)[other]


def quote_gender_problems(
    language: Code, quotations: Sequence[tuple[str, Gender, str]]
) -> list[str]:
    """`gender_problems` for a story's characters: each quotation is (the character, their gender,
    the quotation as the model wrote it). Only Thai is checked."""
    if language != "th":
        return []
    problems = []
    for name, gender, text in quotations:
        other: Gender = "female" if gender == "male" else "male"
        if wrong := _thai_markers(text)[other]:
            problems.append(
                f"{name} is {'a man' if gender == 'male' else 'a woman'}, but says {wrong[0]}, "
                f"which is {_FEMALE if other == 'female' else _MALE} word, in: {text}. Rewrite "
                f"the quotation for {'a man' if gender == 'male' else 'a woman'}, or change "
                f'{name} in "speakers" and fix all of their quotations to match.'
            )
    if len(problems) > MAX_PROBLEMS:
        extra = len(problems) - MAX_PROBLEMS
        problems = [*problems[:MAX_PROBLEMS], f"{extra} more quotations have the same problem."]
    return problems


# A first-person word each gender isn't taught in Thai: a man says ผม (ฉัน is only a woman's word in
# polite speech), and a woman says ดิฉัน or ฉัน.
_NOT_FIRST_PERSON: dict[Gender, frozenset[str]] = {
    "male": frozenset({"ฉัน", "ดิฉัน"}),
    "female": frozenset({"ผม", "กระผม"}),
}


def thai_fits(words: Sequence[str], gender: Gender) -> bool:
    """Whether Thai a learner of `gender` would say uses none of the other gender's words, for
    something the learner says as themselves (a story, an answer), not a speaker in a scene.
    `words` is the text cut into words (`lesson.tokens`), since Thai is written without spaces."""
    other: Gender = "female" if gender == "male" else "male"
    return not _thai_markers(" ".join(words))[other] and not set(words) & _NOT_FIRST_PERSON[gender]
