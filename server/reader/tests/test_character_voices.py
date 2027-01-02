"""Each person in Situations in a voice of their own (character_voices.py)."""

from pathlib import Path
from typing import Any

import pytest
from franki_speech import is_multilingual, is_voice_name, locale_of
from test_app import AUTH
from test_meeting import PLOY, at, did
from test_ordering import MENU
from test_situations import SCENE, START, TURN, client, playing
from test_tutoring import TRY, lesson

from franki_reader.character_voices import (
    PEOPLE,
    gender_of,
    speaker_name,
    voice_for,
    voice_of_line,
    voices_of,
)
from franki_reader.describing import Picture
from franki_reader.gender import GENDERS, full_voices
from franki_reader.languages import LANGUAGES, SPEAKING_LANGUAGES, Code
from franki_reader.situations import Conversation, Roles
from franki_reader.tts import Spoken, TtsFailed

THAI = full_voices(LANGUAGES["th"].voices)
NOI = {"you": "a customer", "them": "the vendor", "name": "Noi", "gender": "male"}


def saying(picture: Picture | None = None, **more: Any) -> Conversation:
    return Conversation("th", SCENE, Roles(**NOI), (), picture=picture, **more)


def test_every_language_has_voices_of_its_own_for_both() -> None:
    assert set(PEOPLE) == set(SPEAKING_LANGUAGES)
    for language, people in PEOPLE.items():
        for gender in GENDERS:
            voices = people[gender]
            assert len({speaker_name(v) for v in voices}) == len(voices) >= 2, (language, gender)
            for v in voices:
                assert is_voice_name(v)
                assert locale_of(v) == LANGUAGES[language].locale or is_multilingual(v)


@pytest.mark.parametrize(
    "voice",
    [
        "th-TH-PremwadeeNeural",
        "th-TH-Premwadee:DragonLatestNeural",
        "th-TH-Premwadee:MAI-Voice-2.1-Flash",
    ],
)
def test_one_person_is_one_voice_whatever_its_kind(voice: str) -> None:
    assert speaker_name(voice) == "Premwadee"
    assert speaker_name("en-US-AvaMultilingualNeural") == "Ava"


def test_the_voices_chosen_in_the_app_come_first_and_as_chosen() -> None:
    chosen = {**THAI, "female": "th-TH-Harper:MAI-Voice-2.1"}
    voices = voices_of("th", "female", chosen)
    assert voices[0] == "th-TH-Harper:MAI-Voice-2.1" and len(voices) == 3


@pytest.mark.parametrize("language", SPEAKING_LANGUAGES)
def test_somebody_keeps_their_voice_and_never_has_the_friends(language: Code) -> None:
    chosen = full_voices(LANGUAGES[language].voices)
    names = [f"Person {n}" for n in range(60)]
    for gender in GENDERS:
        given = [voice_for(language, n, gender, chosen) for n in names]
        assert given == [voice_for(language, n, gender, chosen) for n in names]
        assert set(given) == set(voices_of(language, gender, chosen)) - {chosen[gender]}


def test_a_voice_taken_away_moves_only_the_people_who_had_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    names = [f"Person {n}" for n in range(60)]
    before = {n: voice_for("th", n, "male", THAI) for n in names}
    gone, *left = PEOPLE["th"]["male"]
    monkeypatch.setitem(PEOPLE, "th", {**PEOPLE["th"], "male": tuple(left)})
    after = {n: voice_for("th", n, "male", THAI) for n in names}
    assert {n for n in names if before[n] != after[n]} == {n for n in names if before[n] == gone}


def test_at_the_bar_the_friend_the_waiter_and_who_you_met_all_differ() -> None:
    for gender in GENDERS:
        for friend in GENDERS:
            there = at(here="yes", gender=gender, friend_gender=friend, menu=MENU)
            who = [
                voice_of_line(saying(there), NOI, did(who=w), THAI)
                for w in ("stranger", "friend", "waiter")
            ]
            assert who[1] == THAI[friend]
            assert len({speaker_name(v) for v in who}) == 3, (gender, friend)


def test_somebody_met_again_sounds_the_same_whatever_has_changed() -> None:
    first = voice_of_line(saying(at(here="no")), NOI, did(), THAI)
    changed = {**PLOY.facts, "work": "a baker"}
    later = at(here="no", facts=changed, looks="short hair and a raincoat")
    assert voice_of_line(saying(later), NOI, did(), THAI) == first


def test_the_friend_keeps_the_voice_chosen_for_them() -> None:
    mali = {**NOI, "name": "Mali", "gender": "female"}
    assert voice_of_line(saying(friend=True), mali, None, THAI) == THAI["female"]
    assert voice_of_line(saying(Picture(5)), mali, None, THAI) == THAI["female"]
    # The same name in a scene is somebody else.
    assert voice_of_line(saying(), mali, None, THAI) != THAI["female"]


def test_the_tutor_in_a_lesson_is_not_the_friend() -> None:
    pim = {**NOI, "name": "Pim", "gender": "female"}
    assert voice_of_line(saying(lesson(TRY)), pim, None, THAI) != THAI["female"]


def turn(app: Any) -> dict[str, Any]:
    body = {"language": "th", "scene": SCENE}
    got: dict[str, Any] = app.post("/api/situations/turn", json=body, headers=AUTH).json()
    return got


def test_a_line_is_heard_slowly_in_the_same_voice(tmp_path: Path) -> None:
    play, _ = playing(START)
    app = client(play, tmp=tmp_path)
    got = turn(app)
    assert app.spoken == [(got["line"], got["voice"])]  # type: ignore[attr-defined]
    assert gender_of("th", got["voice"], THAI) == "male"
    slow = {"language": "th", "gender": got["voice"], "line": got["line"]}
    assert app.post("/api/situations/slow", json=slow, headers=AUTH).json()["audio"]
    assert app.spoken[1][1] == f"{got['voice']}@0.65"  # type: ignore[attr-defined]


def test_a_voice_that_isnt_one_of_theirs_is_never_asked_for(tmp_path: Path) -> None:
    app = client(tmp=tmp_path)
    for other in ("en-US-GuyNeural", "th-TH-NobodyNeural", "x' /><evil"):
        slow = {"language": "th", "gender": other, "line": "สวัสดีครับ"}
        app.post("/api/situations/slow", json=slow, headers=AUTH)
    assert {v for _, v in app.spoken} == {"th-TH-NiwatNeural@0.65"}  # type: ignore[attr-defined]


def test_a_voice_azure_refuses_is_left_for_an_hour_and_the_line_said_anyway(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    play, _ = playing(START, {**START, "line": "เชิญครับ"}, TURN)
    app = client(play, tmp=tmp_path)
    asked: list[str] = []

    async def only_the_usual(text: str, voice: str, locale: str, rate: float = 1.0) -> Spoken:
        asked.append(voice)
        if voice != THAI["male"]:
            raise TtsFailed("no such voice")
        return Spoken(b"mp3")

    monkeypatch.setattr(app.engine, "synthesize", only_the_usual)  # type: ignore[attr-defined]
    first = turn(app)
    assert first["audio"] and asked == [first["voice"], THAI["male"]]
    assert turn(app)["audio"] and asked[2:] == [THAI["male"]]


def test_azure_out_of_reach_for_a_moment_costs_nobody_their_voice(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    play, _ = playing(START, {**START, "line": "เชิญครับ"}, TURN)
    app = client(play, tmp=tmp_path)
    asked: list[str] = []
    down = True

    async def down_at_first(text: str, voice: str, locale: str, rate: float = 1.0) -> Spoken:
        asked.append(voice)
        if down:
            raise TtsFailed("Couldn't reach Azure Speech")
        return Spoken(b"mp3")

    monkeypatch.setattr(app.engine, "synthesize", down_at_first)  # type: ignore[attr-defined]
    first = turn(app)
    assert first["audio"] is None and asked == [first["voice"], THAI["male"]]
    down = False
    assert turn(app)["audio"] and asked[2:] == [first["voice"]]
