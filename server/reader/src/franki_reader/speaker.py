"""Speaking about yourself: whether the learner uses a man's or a woman's forms when they talk about
themselves (Polish byłem or byłam, Spanish cansado or cansada, Thai ผม and ครับ or ค่ะ). The app's
setting (src/core/speaker.ts, kept in the collection as `frankiSpeaker`) comes with each request that
writes or checks the learner's own lines, as `speaker`; an older app sends only Thai's `particle`.

Unknown (no choice yet) is its own answer, never a man by default: a request that writes for the
learner then asks for no form that changes with the speaker's gender. The sentence goes in the user
message or an uncached system block, never a cached prompt (as `register.instruction` does).
"""

from typing import Literal

from franki_reader.languages import Code
from franki_reader.lesson import Learner

Speaker = Literal["masculine", "feminine"]

# The languages whose words for what the speaker says about themselves change with the speaker's
# gender: a past tense (byłem, был), an adjective or participle (cansado, fatigué, κουρασμένος), and
# Thai's "I" and polite particle. Thai has its own, fuller rules where it's written for.
GENDERED: frozenset[Code] = frozenset({"pl", "ru", "es", "fr", "el", "th"})


def learner_of(language: Code, speaker: Speaker | None, particle: str | None) -> Learner | None:
    """The learner's gender from a request: its `speaker`, else Thai's `particle` (an older app's),
    else None for not known."""
    if speaker is not None:
        return "male" if speaker == "masculine" else "female"
    if language == "th" and particle in ("khrap", "kha"):
        return "female" if particle == "kha" else "male"
    return None


def voice_of(learner: Learner | None) -> Learner:
    """Who voices the learner's part where someone must: a man until a choice is made, as before."""
    return learner or "male"


def rule(language: Code, learner: Learner | None) -> str:
    """One sentence for a prompt that writes or checks the learner's own words in `language`: the
    forms to use when they speak about themselves, or none that change with the speaker when that
    isn't known. Empty for a language whose forms don't change (and for Thai, whose prompts say it
    their own way)."""
    if language not in GENDERED or language == "th":
        return ""
    if learner is None:
        return (
            "The learner may be a man or a woman, so in what the learner says about themselves use no"
            " form that changes with the speaker's gender."
        )
    who, forms = ("a man", "masculine") if learner == "male" else ("a woman", "feminine")
    return (
        f"The learner is {who}: what the learner says about themselves uses the {forms} forms (a past"
        " tense, an adjective or a participle that agrees with the speaker), and what is said to the"
        f" learner addresses {who}."
    )


def says_note(language: Code, learner: Learner | None, thai_man: str, thai_woman: str) -> str:
    """What a prompt adds where it writes lines the learner says: Thai's own sentence for a man or a
    woman (a man's until a choice is made, as before), and `rule` after a space for the rest."""
    if language == "th":
        return thai_man if voice_of(learner) == "male" else thai_woman
    said = rule(language, learner)
    return f" {said}" if said else ""


# Thai's forms for a man and a woman, for a prompt that checks what the learner wrote.
_THAI_FORMS: dict[Learner, str] = {
    "male": "The learner is a man: ผม and ครับ are right for him, and ฉัน, ดิฉัน, ค่ะ and คะ are not.",
    "female": (
        "The learner is a woman: ดิฉัน or ฉัน, ค่ะ (statements) and คะ (questions) are right for her,"
        " and ผม and ครับ are not."
    ),
}


def judge_note(language: Code, learner: Learner | None) -> str:
    """One sentence for a prompt that checks what the learner wrote about themselves: their forms, and
    to correct a form that doesn't fit them and never one that does. Empty when it isn't known (a
    form of either is right then) or the language's forms don't change."""
    if learner is None:
        return ""
    said = _THAI_FORMS[learner] if language == "th" else rule(language, learner)
    if not said:
        return ""
    return (
        f"{said} Judge and correct the learner's writing by that: never change a form that fits it,"
        " and correct one that doesn't."
    )


def either_speaker(language: Code) -> str:
    """For sentences written ahead for anyone (the Sentences stock, grammar drills), which no request's
    speaker can reach: a line asking for none whose forms say whether the one talking is a man or a
    woman, so a sentence is right for either. Empty for a language whose forms don't change."""
    if language == "th":
        return (
            'Since the learner may be a man or a woman, use no ครับ, ค่ะ or คะ, and no ผม or ดิฉัน for "I":'
            " a sentence must be right for either."
        )
    if language not in GENDERED:
        return ""
    return (
        "Since the learner may be a man or a woman, write no sentence where the one talking uses a"
        " form that changes with their gender (a past tense, an adjective or a participle about"
        " themselves): a sentence must be right for either."
    )
