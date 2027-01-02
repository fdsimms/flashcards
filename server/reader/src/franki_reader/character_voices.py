"""Which voice each person in Situations has (docs/read-and-listen/architecture.md, Situations, "A voice
of their own"). The owner asked for this on 2 January 2027: everyone of one gender had shared a voice.

- The language's friend keeps the first voice of their gender, chosen in the app. They're the one the
  learner talks with most, and nobody else has that voice.
- Everybody else gets one of `PEOPLE`'s by their name, so someone met again, or a scene done again,
  sounds the same without anything being stored. Adding a voice to the list changes who has it and
  nobody else (`_pick`).
- Two people at one table never share a voice while there's another.

The names are as Azure lists them for the owner's region. Its MAI voices come in two kinds: the Flash
ones answer about half a second sooner and cost what the standard ones do (`tts.AZURE_USD_PER_MILLION_CHARS`),
while the others cost about half as much again. So they're the Flash ones, as each line is waited for.
Unchecked against a live key: a line Azure refuses in one is said in the gender's own voice instead
(`clips.speak_clip`).
"""

import hashlib
from collections.abc import Collection, Mapping
from typing import Any, cast

from franki_reader import meeting
from franki_reader.gender import GENDERS
from franki_reader.languages import Code, Gender
from franki_reader.situations import Conversation

# The voices there are for somebody new, a man or a woman. No child's voice (Gisela, Eloise, Marina):
# everyone in Situations is grown up. Only Greek has Multilingual ones, having one of each of its own.
PEOPLE: dict[Code, dict[Gender, tuple[str, ...]]] = {
    "th": {
        "female": (
            "th-TH-Harper:MAI-Voice-2.1-Flash",
            "th-TH-PremwadeeNeural",
            "th-TH-AcharaNeural",
        ),
        "male": (
            "th-TH-Krit:MAI-Voice-2.1-Flash",
            "th-TH-Nattapong:MAI-Voice-2.1-Flash",
            "th-TH-Grant:MAI-Voice-2.1-Flash",
            "th-TH-NiwatNeural",
        ),
    },
    "es": {
        "female": (
            "es-MX-Harper:MAI-Voice-2.1-Flash",
            "es-MX-Valeria:MAI-Voice-2.1-Flash",
            "es-MX-DaliaNeural",
            "es-MX-BeatrizNeural",
            "es-MX-LarissaNeural",
            "es-MX-NuriaNeural",
        ),
        "male": (
            "es-MX-Alejo:MAI-Voice-2.1-Flash",
            "es-MX-Grant:MAI-Voice-2.1-Flash",
            "es-MX-JorgeNeural",
            "es-MX-CecilioNeural",
            "es-MX-LibertoNeural",
            "es-MX-LucianoNeural",
        ),
    },
    "de": {
        "female": (
            "de-DE-Harper:MAI-Voice-2.1-Flash",
            "de-DE-Mia:MAI-Voice-2.1-Flash",
            "de-DE-KatjaNeural",
            "de-DE-AmalaNeural",
            "de-DE-LouisaNeural",
            "de-DE-TanjaNeural",
        ),
        "male": (
            "de-DE-Klaus:MAI-Voice-2.1-Flash",
            "de-DE-Grant:MAI-Voice-2.1-Flash",
            "de-DE-ConradNeural",
            "de-DE-BerndNeural",
            "de-DE-ChristophNeural",
            "de-DE-KillianNeural",
        ),
    },
    "fr": {
        "female": (
            "fr-FR-Harper:MAI-Voice-2.1-Flash",
            "fr-FR-Soleil:MAI-Voice-2.1-Flash",
            "fr-FR-DeniseNeural",
            "fr-FR-BrigitteNeural",
            "fr-FR-CelesteNeural",
            "fr-FR-JosephineNeural",
        ),
        "male": (
            "fr-FR-Marc:MAI-Voice-2.1-Flash",
            "fr-FR-Grant:MAI-Voice-2.1-Flash",
            "fr-FR-HenriNeural",
            "fr-FR-AlainNeural",
            "fr-FR-JeromeNeural",
            "fr-FR-MauriceNeural",
        ),
    },
    "ru": {
        "female": (
            "ru-RU-Harper:MAI-Voice-2.1-Flash",
            "ru-RU-Masha:MAI-Voice-2.1-Flash",
            "ru-RU-SvetlanaNeural",
            "ru-RU-DariyaNeural",
        ),
        "male": (
            "ru-RU-Lev:MAI-Voice-2.1-Flash",
            "ru-RU-Grant:MAI-Voice-2.1-Flash",
            "ru-RU-DmitryNeural",
        ),
    },
    "pl": {
        "female": (
            "pl-PL-Harper:MAI-Voice-2.1-Flash",
            "pl-PL-ZofiaNeural",
            "pl-PL-AgnieszkaNeural",
        ),
        "male": ("pl-PL-Grant:MAI-Voice-2.1-Flash", "pl-PL-MarekNeural"),
    },
    "nb": {
        "female": (
            "nb-NO-Harper:MAI-Voice-2.1-Flash",
            "nb-NO-PernilleNeural",
            "nb-NO-IselinNeural",
        ),
        "male": ("nb-NO-Grant:MAI-Voice-2.1-Flash", "nb-NO-FinnNeural"),
    },
    "el": {
        "female": (
            "el-GR-AthinaNeural",
            "en-US-AvaMultilingualNeural",
            "en-US-EmmaMultilingualNeural",
        ),
        "male": (
            "el-GR-NestorasNeural",
            "en-US-AndrewMultilingualNeural",
            "en-US-BrianMultilingualNeural",
        ),
    },
    "ja": {
        "female": ("ja-JP-NanamiNeural", "ja-JP-MayuNeural", "ja-JP-ShioriNeural"),
        "male": (
            "ja-JP-KeitaNeural",
            "ja-JP-DaichiNeural",
            "ja-JP-NaokiNeural",
            "ja-JP-MasaruMultilingualNeural",
        ),
    },
    "en": {
        "female": (
            "en-US-JennyNeural",
            "en-US-AriaNeural",
            "en-US-AvaMultilingualNeural",
            "en-US-EmmaMultilingualNeural",
        ),
        "male": (
            "en-US-GuyNeural",
            "en-US-DavisNeural",
            "en-US-AndrewMultilingualNeural",
            "en-US-BrianMultilingualNeural",
        ),
    },
}

# What the waiter goes by: the same one works at the bar every night.
_WAITER = "the waiter"


def speaker_name(voice: str) -> str:
    """Whose voice it is, in any of its kinds: th-TH-PremwadeeNeural and th-TH-Premwadee:DragonLatestNeural
    are both Premwadee."""
    name = voice.partition(":")[0].split("-", 2)[-1]
    return name.removesuffix("Neural").removesuffix("Multilingual")


def voices_of(language: Code, gender: Gender, chosen: Mapping[str, str]) -> tuple[str, ...]:
    """Every voice somebody of `gender` can have, each person's once: the two chosen in the app
    (`chosen`, `Engine.voices_for`) as they were chosen, then the rest."""
    out: dict[str, str] = {}
    for voice in (chosen[gender], chosen[f"{gender}2"], *PEOPLE.get(language, {}).get(gender, ())):
        out.setdefault(speaker_name(voice), voice)
    return tuple(out.values())


def _pick(name: str, voices: Collection[str]) -> str:
    """The voice that goes with a name: each is scored with it, and the highest has it, so a voice
    added or taken away moves only the people it's for."""
    who = " ".join(name.split())
    return max(voices, key=lambda v: hashlib.sha256(f"{who}|{speaker_name(v)}".encode()).digest())


def voice_for(
    language: Code,
    name: str,
    gender: Gender,
    chosen: Mapping[str, str],
    taken: Collection[str] = (),
) -> str:
    """The voice of somebody who isn't the friend: never the friend's, nor one of `taken`, unless
    there's no other."""
    there = [v for v in voices_of(language, gender, chosen) if v != chosen[gender]]
    free = [v for v in there if v not in taken]
    return _pick(name, free or there or [chosen[gender]])


def voice_of_line(
    conversation: Conversation, roles: Mapping[str, Any] | None, did: Any, chosen: Mapping[str, str]
) -> str:
    """The voice of whoever says a line. `roles`: who the learner is talking with; `did`: what the
    line did in the picture, which at the bar says who said it."""
    language, picture = conversation.language, conversation.picture
    there = picture.meeting if picture else None
    if picture and there:
        friend = cast(Gender, there.friend_gender)
        met = voice_for(language, there.name, cast(Gender, there.gender), chosen)
        who = meeting.who_speaks(did, picture)
        if who == "waiter":
            gender = meeting.waiter_voice(there, language).removesuffix("2")
            return voice_for(language, _WAITER, cast(Gender, gender), chosen, (met,))
        return chosen[friend] if who == "friend" else met
    gender = cast(Gender, roles["gender"] if roles else "male")
    # In a game with a picture that's neither at a stall nor with the tutor, it's the friend who can't see it.
    if (
        conversation.friend
        or roles is None
        or (picture and not (picture.stall or picture.lesson or picture.play or picture.drill))
    ):
        return chosen[gender]
    return voice_for(language, roles["name"], gender, chosen)


def gender_of(language: Code, voice: str, chosen: Mapping[str, str]) -> Gender | None:
    """The gender of a voice somebody in Situations can have, which the app sends back to hear a line
    slowly; None for anything else."""
    return next((g for g in GENDERS if voice in voices_of(language, g, chosen)), None)
