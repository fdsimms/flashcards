"""Speaking about yourself: whether the learner uses a man's or a woman's forms when they talk about
themselves (Polish byłem or byłam, Thai ผม and ครับ or ดิฉัน and ค่ะ). The app's setting
(src/core/speaker.ts, src/anki/speaker.ts) is one collection config value, `frankiSpeaker`:
"masculine", "feminine", or nothing until the learner chooses. Read & Listen follows it through each
request (server/reader's speaker.py); here the tools that hand Claude a learner's own lines to write
(note_guide, get_cram) say which forms to use.
"""

from __future__ import annotations

from typing import Literal

from anki.collection import Collection

SPEAKER_KEY = "frankiSpeaker"

Speaker = Literal["masculine", "feminine"]

# The languages whose words for what the speaker says about themselves change with the speaker's
# gender, by the app's code and by the name note_guide takes (server/reader's speaker.GENDERED).
GENDERED = {"pl": "polish", "ru": "russian", "es": "spanish", "fr": "french", "el": "greek", "th": "thai"}

_WHERE = "Franki: Settings, Speaking, Speaking about yourself"


def stored_speaker(col: Collection) -> Speaker | None:
    """The learner's choice, or None when there is none (or it's not one the app writes)."""
    value = col.get_config(SPEAKER_KEY, None)
    return value if value in ("masculine", "feminine") else None


def speaker_note(language: str, speaker: Speaker | None) -> str:
    """How to write a line the learner says about themselves in `language` (a code like "pl" or a
    name like "polish"): a Context sentence in the first person, a talking point, a cram phrase.
    Empty for a language whose forms don't change with the speaker."""
    key = language.strip().lower()
    name = GENDERED.get(key) or (key if key in GENDERED.values() else "")
    if not name:
        return ""
    if name == "thai":
        if speaker == "feminine":
            return 'The learner is a woman: in a line the learner says, "I" is ดิฉัน or ฉัน, and a polite sentence ends with ค่ะ (คะ in a question), never ผม or ครับ.'
        if speaker == "masculine":
            return 'The learner is a man: in a line the learner says, "I" is ผม, and a polite sentence ends with ครับ, never ฉัน, ดิฉัน, ค่ะ or คะ.'
        return f"The learner hasn't said whether they're a man or a woman ({_WHERE}). Until they do, write their lines as a man's (ผม, ครับ), as Franki does."
    if speaker is None:
        return (f"The learner hasn't said whether they're a man or a woman ({_WHERE}). Until they do, a line the learner says about themselves "
                "uses no form that changes with the speaker's gender (a past tense, an adjective or a participle that agrees with them).")
    who, forms = ("a man", "masculine") if speaker == "masculine" else ("a woman", "feminine")
    return (f"The learner is {who}: a line the learner says about themselves uses the {forms} forms (a past tense, an adjective or a participle "
            "that agrees with the speaker, as in Polish byłem or byłam).")  # fmt: skip
