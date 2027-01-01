"""Videos (video.py): a YouTube video's subtitles added as a text to read along with it."""

import asyncio
import itertools
import random
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES
from test_own_text import AUTH, NOW, THAI, Translator, settle

from franki_reader import store, video, video_store
from franki_reader.app import create_app
from franki_reader.engine import Engine, Retranslating
from franki_reader.video import Captions, Cue, VideoRefused

ID = "dQw4w9WgXcQ"


def test_reads_the_id_out_of_the_links_people_share() -> None:
    for link in (
        f"https://www.youtube.com/watch?v={ID}",
        f"https://m.youtube.com/watch?feature=share&v={ID}&t=30",
        f"https://youtu.be/{ID}?si=abc",
        f"https://www.youtube.com/shorts/{ID}",
        f"youtube.com/live/{ID}",
        f"https://music.youtube.com/watch?v={ID}",
        f"  {ID} ",
    ):
        assert video.video_id(link) == ID, link
    assert video.video_id("https://vimeo.com/12345") is None
    assert video.video_id("https://www.youtube.com/@channel") is None


def test_cues_lose_sound_marks_and_end_when_the_next_begins() -> None:
    cues = video.timed(
        [
            (2.0, 3.0, "&gt;&gt; Dzień dobry,\nco podać?"),
            (0.5, 1.0, "[Muzyka]"),
            (4.0, 2.5, "Poproszę kawę ♪"),
        ]
    )
    assert cues == [Cue(2000, 4000, "Dzień dobry, co podać?"), Cue(4000, 6500, "Poproszę kawę")]


def test_a_long_cue_is_cut_into_lines_with_its_time_shared_by_length() -> None:
    first = "Pierwsze zdanie jest całkiem długie i ma sporo słów w sobie."
    second = "Drugie zdanie jest równie długie, ale kończy się tutaj już teraz."
    third = "Trzecie jest krótkie."
    cues = video.lines_of([Cue(0, 10_000, f"{first} {second} {third}", True)], "pl")
    # Whole sentences are packed up to the limit, never cut mid-sentence.
    assert [c.text for c in cues] == [f"{first} {second}", third]
    assert all(len(c.text) <= video.MAX_LINE_CHARS for c in cues)
    assert cues[0].start_ms == 0 and cues[-1].end_ms == 10_000
    assert [c.turn for c in cues] == [True] + [False] * (len(cues) - 1)
    assert all(a.end_ms == b.start_ms for a, b in itertools.pairwise(cues))


def test_a_long_thai_cue_is_cut_at_spaces_and_a_run_with_none_at_the_limit() -> None:
    words = " ".join(["ช่วงนี้ฝนตก"] * 20)
    lines = video.lines_of([Cue(0, 8000, words)], "th")
    assert len(lines) > 1
    assert all(len(c.text) <= 70 for c in lines)
    assert " ".join(c.text for c in lines) == words
    unbroken = video.lines_of([Cue(0, 1000, "あ" * 130)], "ja")
    assert [len(c.text) for c in unbroken] == [60, 60, 10]


def test_thai_cues_are_run_together_and_cut_between_words_with_their_own_times() -> None:
    # A cue ended mid-word: วัน | อังคาร. Neither the cue's edge nor the limit may be where a line ends.
    cues = [
        Cue(32_000, 38_000, "ครูหญิงคะวันนี้วันนี้วันอะไรคะวันนี้วัน"),
        Cue(38_000, 45_000, "อังคารค่ะวันอังคาร"),
        Cue(45_000, 50_000, "วันที่เท่าไหร่คะวันที่"),
    ]
    lines = video.lines_of(cues, "th")
    assert "".join(c.text for c in lines) == "".join(c.text for c in cues)
    assert all(len(c.text) <= 70 for c in lines)
    assert not lines[0].text.endswith("วัน") or len(lines) == 1
    assert lines[0].start_ms == 32_000 and lines[-1].end_ms == 50_000
    assert all(a.end_ms == b.start_ms for a, b in itertools.pairwise(lines))
    # A long unspaced run is cut between words, never inside one.
    long = video.lines_of([Cue(0, 9000, "ช่วงนี้ฝนตก" * 20)], "th")
    assert len(long) > 1 and all(len(c.text) <= 70 for c in long)
    assert all(c.text.startswith("ช่วงนี้") and c.text.endswith("ฝนตก") for c in long)
    # A new speaker starts a line of their own.
    turned = video.lines_of([Cue(0, 1000, "สวัสดีค่ะ"), Cue(1000, 2000, "สวัสดีครับ", True)], "th")
    assert [c.text for c in turned] == ["สวัสดีค่ะ", "สวัสดีครับ"] and turned[1].turn


def said(words: str, gaps: dict[int, int] | None = None, each: int = 300) -> list[Cue]:
    """Thai words written with spaces between them as a cue each, one after another, with a pause in
    milliseconds before some."""
    cues: list[Cue] = []
    at = 0
    for i, word in enumerate(words.split()):
        at += (gaps or {}).get(i, 0)
        cues.append(Cue(at, at + each, word))
        at += each
    return cues


BEACH = "ที่ ชายหาด มี คนไทย เยอะ เยอะ มาก"


def test_a_thai_line_starts_exactly_when_its_first_word_is_said() -> None:
    cues = said(" ".join([BEACH] * 12))
    lines = video.lines_of(cues, "th")
    assert len(lines) > 3 and all(len(c.text) <= 70 for c in lines)
    assert "".join(c.text for c in lines) == "".join(c.text for c in cues)
    # Each word takes as long whatever its letters, so a start shared out by length would be off.
    begins = {c.start_ms: c.text for c in cues}
    assert all(line.text.startswith(begins[line.start_ms]) for line in lines)
    assert all(a.end_ms == b.start_ms for a, b in itertools.pairwise(lines))


def test_a_thai_line_ends_at_its_longest_pause_and_leaves_the_pause_out() -> None:
    # Pauses before the second sentence (long), inside it (short) and after one word (too soon).
    cues = said(" ".join([BEACH] * 4), {1: 900, 7: 800, 10: 300})
    first, second, *_ = video.lines_of(cues, "th")
    assert first.text == BEACH.replace(" ", "") and second.text.startswith("ที่ชายหาดมี")
    assert (first.end_ms, second.start_ms) == (cues[6].end_ms, cues[7].start_ms)
    assert second.start_ms - first.end_ms == 800


def test_a_line_inside_a_longer_cue_is_cut_where_the_next_cue_begins() -> None:
    # As in a transcript kept before each word had a cue, and in subtitles: a cue's start is known.
    phrase = BEACH.replace(" ", "")
    cues = [Cue(i * 2000, i * 2000 + 2000, phrase) for i in range(6)]
    lines = video.lines_of(cues, "th")
    assert [c.start_ms for c in lines] == [0, 4000, 8000]
    assert all(c.text == phrase * 2 for c in lines)


def test_english_inside_thai_keeps_its_spaces() -> None:
    cues = said("Welcome to Riam Thai Podcast วันนี้ เรา จะ คุย")
    assert [c.text for c in video.lines_of(cues, "th")] == [
        "Welcome to Riam Thai Podcast วันนี้เราจะคุย"
    ]
    # A space between English words is no place for a Thai line to end.
    long = video.lines_of(said(f"{BEACH} {BEACH} Riam Thai Podcast {BEACH} {BEACH}"), "th")
    assert not any(c.text.endswith(("Riam", "Riam Thai")) for c in long)


def test_fragments_join_into_lines_until_a_sentence_ends() -> None:
    cues = [
        Cue(0, 1000, "no i wtedy"),
        Cue(1000, 2000, "poszliśmy do"),
        Cue(2000, 3000, "sklepu po chleb."),
        Cue(3000, 9000, "To był bardzo długi dzień w pracy i wszyscy byli zmęczeni."),
    ]
    assert video.lines_of(cues, "pl") == [
        Cue(0, 3000, "no i wtedy poszliśmy do sklepu po chleb."),
        cues[3],
    ]
    # Japanese is joined with no space.
    assert (
        video.lines_of([Cue(0, 1, "今日は"), Cue(1, 2, "いい天気。")], "ja")[0].text
        == "今日はいい天気。"
    )


def test_an_empty_or_too_long_video_is_refused_saying_why() -> None:
    with pytest.raises(VideoRefused, match="no words"):
        video.checked(Captions(ID, "t", "c", False, ()))
    long = Captions(ID, "t", "c", False, (Cue(0, (video.MAX_SECONDS + 60) * 1000, "a"),))
    with pytest.raises(VideoRefused, match="61 minutes"):
        video.checked(long)


def test_matches_youtubes_language_codes() -> None:
    assert video.matches("es-419", "es") and video.matches("no", "nb") and video.matches("PL", "pl")
    assert not video.matches("pt-BR", "pl")


def test_the_phones_subtitles_are_read_as_cues_are() -> None:
    got = video.from_phone(
        ID,
        "  Kawa ",
        " Easy Polish ",
        False,
        [(1.0, 2.0, "Dzie&#39;n <i>dobry</i>"), (3.0, 1.0, "[Muzyka]")],
    )
    assert (got.video_id, got.title, got.channel, got.generated) == (
        ID,
        "Kawa",
        "Easy Polish",
        False,
    )
    assert got.cues == (Cue(1000, 3000, "Dzie'n dobry"),)
    assert video.from_phone(ID, " ", "", True, []).title == "A video"


THAI_CUES = tuple(
    Cue(i * 3000, i * 3000 + 2500, line)
    for i, line in enumerate(THAI.replace("\n\n", " ").split(" "))
)


def engine(translator: Translator | None) -> Engine:
    conn = store.connect(":memory:")
    store.save_snapshot(conn, ENTRIES, NOW)
    return Engine(conn, None, None, lambda: NOW, random.Random(1), write_translation=translator)


def test_adding_makes_one_unrecorded_text_with_each_lines_times() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        text_id = e.add_video("th", Captions(ID, "ข้าวเหนียว", "Thai Street", True, THAI_CUES))
        # Until it is translated it is listed as being made, tagged so Listen puts it in Videos.
        assert [(j.reason, j.watch) for j in e.writing("th")] == [("own", "video")]
        await settle(e)
        assert e.writing("th") == []
        [text] = store.own_texts(e.conn, "th")
        assert text.id == text_id and text.title == "ข้าวเหนียว"
        assert [ln.english for ln in text.lines][:2] == ["English 0", "English 1"]
        kept = video_store.of(e.conn, text_id)
        assert kept is not None and kept.video_id == ID and kept.generated
        assert len(kept.times) == len(text.lines) and kept.times[0][0] == 0
        assert not e.has_audio(text_id, 0)

    asyncio.run(scenario())


def sent() -> dict[str, Any]:
    """The subtitles as the phone sends them (src/reader/youtubeCaptions.ts)."""
    return {
        "title": "ข้าวเหนียว",
        "channel": "Thai Street",
        "generated": True,
        "cues": [
            {"start": c.start_ms / 1000, "duration": (c.end_ms - c.start_ms) / 1000, "text": c.text}
            for c in THAI_CUES
        ],
    }


def test_the_routes_preview_add_and_send_the_video_with_the_text() -> None:
    e = engine(Translator())
    body = {"language": "th", "link": f"https://youtu.be/{ID}", "captions": sent()}
    with TestClient(create_app(e, "open sesame", None)) as c:
        preview = c.post("/api/videos/preview", json=body, headers=AUTH)
        assert preview.status_code == 200, preview.json()
        p = preview.json()
        assert p["video_id"] == ID and p["generated"] and p["channel"] == "Thai Street"
        assert p["seconds"] > 0 and 0 < p["coverage"] <= 1 and p["cost_usd"] >= 0
        added = c.post("/api/videos", json=body, headers=AUTH)
        assert added.status_code == 202
        not_a_link = c.post("/api/videos/preview", json={**body, "link": "hello"}, headers=AUTH)
        assert not_a_link.status_code == 422 and "isn't a link" in not_a_link.json()["detail"]
        assert c.post("/api/videos", json=body).status_code == 401
    asyncio.run(settle(e))
    with TestClient(create_app(e, "open sesame", None)) as c:
        shelf = c.get("/api/shelf?language=th", headers=AUTH).json()
        # Its length is when its last subtitle ends.
        assert shelf["own"][0]["video"] == {
            "id": ID,
            "channel": "Thai Street",
            "generated": True,
            "seconds": p["seconds"],
        }
        text = c.get(f"/api/texts/{shelf['own'][0]['id']}", headers=AUTH).json()
        assert text["video"]["id"] == ID and len(text["video"]["times"]) == len(text["lines"])
        assert not any(line["audio"] for line in text["lines"])


def test_subtitles_with_no_words_are_refused_saying_why() -> None:
    e = engine(Translator())
    body = {
        "language": "th",
        "link": ID,
        "captions": {**sent(), "cues": [{"start": 0, "duration": 1, "text": "[Music]"}]},
    }
    with TestClient(create_app(e, "open sesame", None)) as c:
        r = c.post("/api/videos/preview", json=body, headers=AUTH)
        assert r.status_code == 422 and "no words" in r.json()["detail"]


def test_the_shelf_route_says_which_videos_are_added_and_adding_twice_makes_one() -> None:
    e = engine(Translator())
    body = {"language": "th", "link": f"https://youtu.be/{ID}", "captions": sent()}
    ask = {"language": "th", "ids": [ID, "AAAAAAAAAAA"]}
    with TestClient(create_app(e, "open sesame", None)) as c:
        assert c.post("/api/videos/shelf", json=ask, headers=AUTH).json() == {
            "videos": [],
            "marked": [],
        }
        first = c.post("/api/videos", json=body, headers=AUTH).json()["id"]
        assert c.post("/api/videos", json=body, headers=AUTH).json()["id"] == first
        [have] = c.post("/api/videos/shelf", json=ask, headers=AUTH).json()["videos"]
        assert (have["video_id"], have["text_id"]) == (ID, first)
        other = c.post("/api/videos/shelf", json={**ask, "language": "pl"}, headers=AUTH)
        assert other.json() == {"videos": [], "marked": []}
        assert have["watched"] is False
    asyncio.run(settle(e))
    assert len(store.own_texts(e.conn, "th")) == 1
    # Watched to the end (Watch's Finished), the list says so.
    store.log_reading(e.conn, first, store.Reading(None, True, (), (), None, False, 60), NOW)
    with TestClient(create_app(e, "open sesame", None)) as c:
        [have] = c.post("/api/videos/shelf", json=ask, headers=AUTH).json()["videos"]
        assert have["watched"] is True


CHANNEL = "UCbxb2fqe9oNgglAoYqsYOtQ"


def test_following_a_channel_keeps_what_the_phone_listed_and_where_new_ones_count_from() -> None:
    e = engine(None)
    body = {
        "kind": "channel",
        "source": CHANNEL,
        "language": "de",
        "title": "Easy German",
        "thumbnail": "https://yt3.example/a.jpg",
        "seen": [ID],
    }
    with TestClient(create_app(e, "open sesame", None)) as c:
        assert c.get("/api/videos/follows", headers=AUTH).json() == {"follows": []}
        assert c.post("/api/videos/follow", json=body).status_code == 401
        got = c.post("/api/videos/follow", json=body, headers=AUTH)
        assert got.status_code == 200, got.json()
        assert got.json() == {**body, "author": ""}
        # A playlist is followed apart from its channel.
        playlist = {**body, "kind": "playlist", "source": "PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg"}
        assert c.post("/api/videos/follow", json=playlist, headers=AUTH).status_code == 200
        # Following again only brings it up to date, and opening it moves where new ones count from.
        c.post("/api/videos/follow", json={**body, "title": "Easy German!"}, headers=AUTH)
        listed = c.get("/api/videos/follows", headers=AUTH).json()["follows"]
        assert [(f["kind"], f["title"]) for f in listed] == [
            ("channel", "Easy German!"),
            ("playlist", "Easy German"),
        ]
        later = [ID, "AAAAAAAAAAA"]
        seen = {"kind": "channel", "source": CHANNEL, "seen": later}
        assert c.post("/api/videos/seen", json=seen, headers=AUTH).status_code == 204
        assert c.get("/api/videos/follows", headers=AUTH).json()["follows"][0]["seen"] == later
        gone = c.post(
            "/api/videos/unfollow", json={"kind": "channel", "source": CHANNEL}, headers=AUTH
        )
        assert gone.status_code == 204
        [left] = c.get("/api/videos/follows", headers=AUTH).json()["follows"]
        assert left["kind"] == "playlist"


def test_a_follow_is_refused_when_its_details_are_malformed_or_there_are_too_many() -> None:
    e = engine(None)
    body = {"kind": "channel", "source": CHANNEL, "language": "de", "title": "E", "seen": []}
    with TestClient(create_app(e, "open sesame", None)) as c:
        for bad in (
            {"source": "UC../../x"},
            {"kind": "playlist", "source": "RDdQw4w9WgXcQabc"},
            {"source": "PLk1fjOl39-50kWobutO8NVFzbw9PHtbbg"},
            {"thumbnail": "javascript:alert(1)"},
            {"seen": ["not a video id"]},
            {"title": ""},
            {"language": "xx"},
        ):
            assert (
                c.post("/api/videos/follow", json={**body, **bad}, headers=AUTH).status_code == 422
            )
    for i in range(video_store.MAX_FOLLOWS):
        f = video_store.Followed("playlist", f"PL{i:020d}", "de", f"P {i}", "", "", ())
        video_store.follow(e.conn, f, NOW)
    with TestClient(create_app(e, "open sesame", None)) as c:
        full = c.post("/api/videos/follow", json=body, headers=AUTH)
        assert full.status_code == 422 and "up to 40" in full.json()["detail"]
        # One already followed can still be brought up to date when the list is full.
        again = {**body, "kind": "playlist", "source": f"PL{0:020d}", "title": "New name"}
        assert c.post("/api/videos/follow", json=again, headers=AUTH).status_code == 200
        assert video_store.follows(e.conn)[0].title == "New name"


def test_a_speaker_mark_starts_a_cue_of_its_own_and_is_never_joined_to_the_one_before() -> None:
    cues = video.timed([(0.0, 4.0, "สวัสดีค่ะ >> สวัสดีค่ะ"), (4.0, 2.0, ">> ครับ"), (6.0, 1.0, "ไป")])
    assert [(c.text, c.turn) for c in cues] == [
        ("สวัสดีค่ะ", False),
        ("สวัสดีค่ะ", True),
        ("ครับ", True),
        ("ไป", False),
    ]
    # The first cue's time is shared out by length, so each piece keeps a time of its own.
    assert cues[0].end_ms == cues[1].start_ms == 2000
    # "ครับ" is too short to stand alone, but a new speaker's words aren't joined to the line before.
    assert [(c.text, c.turn) for c in video.lines_of(cues, "th")][:2] == [
        ("สวัสดีค่ะ", False),
        ("สวัสดีค่ะ", True),
    ]
    # A short cue joins the one before when no one new starts (with no space, as Thai is written), and the line keeps the first's mark.
    joined = video.lines_of([Cue(0, 1, "ครับ", True), Cue(1, 2, "ไป")], "th")
    assert joined == [Cue(0, 2, "ครับไป", True)]


def test_a_description_loses_its_links_and_is_cut_short() -> None:
    got = video.from_phone(
        ID,
        "t",
        "c",
        False,
        [],
        "Kruu Noon and Kruu Ae.\nhttps://example.com/x?y=1 Follow www.example.com",
    )
    assert got.description == "Kruu Noon and Kruu Ae. Follow"
    assert len(video.describe("word " * 1000)) <= video.MAX_DESCRIPTION + 1
    assert video.from_phone(ID, "t", "c", False, []).description == ""


LONG_CUES = tuple(
    Cue(i * 3000, i * 3000 + 2500, "ฉันอยากกินข้าวเหนียวมะม่วงครับ", i == 5) for i in range(300)
)


def test_a_video_is_translated_with_what_it_is_and_the_lines_before_each_run() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        captions = Captions(ID, "Is it poisonous?", "Kruu Noon", True, LONG_CUES, "A talk.")
        text_id = e.add_video("th", captions)
        await settle(e)
        kept = video_store.of(e.conn, text_id)
        assert kept is not None
        assert (kept.title, kept.description) == ("Is it poisonous?", "A talk.")
        # Thai cues run together, so the new speaker's line is not the cue's number.
        lines = video.lines_of(LONG_CUES, "th")
        assert len(kept.turns) == len(kept.times) == len(lines)
        assert [i for i, t in enumerate(kept.turns) if t] == [
            i for i, c in enumerate(lines) if c.turn
        ]

    asyncio.run(scenario())
    first, second = translator.contexts[0], translator.contexts[1]
    assert first is not None and second is not None and len(translator.asked) > 1
    assert (first.kind, first.title, first.source) == (
        "YouTube video",
        "Is it poisonous?",
        "Kruu Noon",
    )
    turn = next(i for i, c in enumerate(video.lines_of(LONG_CUES, "th")) if c.turn)
    assert first.before == () and first.turns[turn] and not first.turns[0]
    assert len(first.turns) == len(translator.asked[0])
    # The second run sees the end of the first with its English.
    assert [line for line, _ in second.before] == translator.asked[0][-6:]
    assert [english for _, english in second.before] == [
        f"English {i}" for i in range(len(translator.asked[0]) - 6, len(translator.asked[0]))
    ]


def test_a_pasted_text_is_translated_with_no_context() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        e.add_own_text("th", "ฉันอยากกินข้าวเหนียวมะม่วงครับ ฉันอยากกินครับ", "")
        await settle(e)

    asyncio.run(scenario())
    assert translator.contexts == [None]


def test_translating_a_video_again_replaces_its_english_with_context_and_costs_once() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        text_id = e.add_video("th", Captions(ID, "ข้าวเหนียว", "Thai Street", True, THAI_CUES))
        await settle(e)
        before = store.get_text(e.conn, text_id)
        assert before is not None
        # Back to how a video added before the translator was told anything is: other English.
        store.save_own_run(e.conn, text_id, 0, ["Old"] * len(before.lines), 0.0)
        asked = len(translator.asked)
        assert e.retranslation(text_id) is None
        e.retranslate(text_id)
        assert e.retranslation(text_id) == (0, len(before.lines))
        with pytest.raises(Retranslating):
            e.retranslate(text_id)
        await settle(e)
        assert e.retranslation(text_id) is None
        after = store.get_text(e.conn, text_id)
        assert after is not None and after.lines[0].english == "English 0"
        assert len(translator.asked) == asked + 1
        context = translator.contexts[-1]
        assert context is not None and context.title == "ข้าวเหนียว"
        e.retranslate(text_id)  # and again once it has finished
        await settle(e)

    asyncio.run(scenario())


def test_only_a_video_or_an_episode_is_translated_again() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        [pasted] = e.add_own_text("th", THAI)
        await settle(e)
        with pytest.raises(KeyError):
            e.retranslate(pasted)
        with pytest.raises(KeyError):
            e.retranslate(999)

    asyncio.run(scenario())


def test_the_translate_again_route() -> None:
    e = engine(Translator())
    with TestClient(create_app(e, "open sesame", None)) as c:
        assert c.post("/api/texts/999/translate-again", headers=AUTH).status_code == 404


def test_marking_videos_watched_works_for_one_never_prepared_and_is_not_a_reading() -> None:
    e = engine(Translator())
    other = "AAAAAAAAAAA"
    ask = {"language": "th", "ids": [ID, other]}
    with TestClient(create_app(e, "open sesame", None)) as c:
        mark = {"kind": "video", "items": [ID, ID], "on": True}
        assert c.post("/api/marks", json=mark, headers=AUTH).json() == {"changed": 1}
        # Again: nothing new to mark. It is listed whether or not it is on the shelf.
        assert c.post("/api/marks", json=mark, headers=AUTH).json() == {"changed": 0}
        shelf = c.post("/api/videos/shelf", json=ask, headers=AUTH).json()
        assert shelf == {"videos": [], "marked": [ID]}
        [listed] = c.get("/api/marks?kind=video", headers=AUTH).json()["marks"]
        assert (listed["source"], listed["item"]) == ("", ID)
        # Taking it off.
        off = c.post("/api/marks", json={**mark, "on": False}, headers=AUTH).json()
        assert off == {"changed": 1}
        assert c.post("/api/videos/shelf", json=ask, headers=AUTH).json()["marked"] == []
    # Never a reading: nothing was logged, so the shelf's `watched` stays false.
    assert e.conn.execute("SELECT COUNT(*) FROM readings").fetchone() == (0,)


def test_a_mark_is_refused_when_it_does_not_fit_its_kind() -> None:
    e = engine(None)
    with TestClient(create_app(e, "open sesame", None)) as c:
        for body in (
            {"kind": "video", "items": ["short"], "on": True},
            {"kind": "video", "source": "https://x.example/feed", "items": [ID], "on": True},
            {"kind": "episode", "items": ["guid-1"], "on": True},
            {"kind": "episode", "source": "https://x.example/feed", "items": [], "on": True},
        ):
            assert c.post("/api/marks", json=body, headers=AUTH).status_code == 422, body
        assert (
            c.post("/api/marks", json={"kind": "video", "items": [ID], "on": True}).status_code
            == 401
        )


def test_the_media_route_lists_videos_with_where_each_stands() -> None:
    e = engine(Translator())
    body = {"language": "th", "link": f"https://youtu.be/{ID}", "captions": sent()}
    with TestClient(create_app(e, "open sesame", None)) as c:
        first = c.post("/api/videos", json=body, headers=AUTH).json()["id"]
        [item] = c.get("/api/media?kind=video&language=th", headers=AUTH).json()["items"]
        assert (item["text_id"], item["video_id"], item["from_name"]) == (first, ID, "Thai Street")
        assert (item["status"], item["finished_at"], item["readings"], item["marked"]) == (
            "ready",
            None,
            0,
            False,
        )
        assert c.get("/api/media?kind=video&language=pl", headers=AUTH).json() == {"items": []}
        assert c.get("/api/media?kind=video&limit=0", headers=AUTH).status_code == 422
        c.post("/api/marks", json={"kind": "video", "items": [ID], "on": True}, headers=AUTH)
        [item] = c.get("/api/media?kind=video", headers=AUTH).json()["items"]
        assert item["marked"] is True
    asyncio.run(settle(e))
    store.log_reading(e.conn, first, store.Reading(None, True, (), (), None, False, 60), NOW)
    with TestClient(create_app(e, "open sesame", None)) as c:
        [item] = c.get("/api/media?kind=video", headers=AUTH).json()["items"]
        assert (item["status"], item["readings"]) == ("read", 1)
        assert item["finished_at"].startswith("2026-11-25T09:00")


def test_a_videos_publish_day_is_kept_with_it_and_listed_and_a_bad_one_is_dropped() -> None:
    assert video.published_day("2026-03-14") == "2026-03-14"
    assert video.published_day(" 2026-03-14T09:00:00-07:00") == "2026-03-14"
    assert video.published_day("3 years ago") == "" and video.published_day("") == ""
    e = engine(Translator())
    other = "AAAAAAAAAAA"
    with TestClient(create_app(e, "open sesame", None)) as c:
        c.post(
            "/api/videos",
            json={
                "language": "th",
                "link": f"https://youtu.be/{ID}",
                "captions": {**sent(), "published": "2026-03-14"},
            },
            headers=AUTH,
        )
        c.post(
            "/api/videos",
            json={
                "language": "th",
                "link": f"https://youtu.be/{other}",
                "captions": {**sent(), "published": "last week"},
            },
            headers=AUTH,
        )
        # An app from before it sends none.
        none = {"language": "th", "link": "https://youtu.be/BBBBBBBBBBB", "captions": sent()}
        assert c.post("/api/videos", json=none, headers=AUTH).status_code == 202
        got = {
            x["video_id"]: x["published"]
            for x in c.get("/api/media?kind=video", headers=AUTH).json()["items"]
        }
    assert got == {ID: "2026-03-14", other: None, "BBBBBBBBBBB": None}
    assert video_store.of(e.conn, 1) is not None
