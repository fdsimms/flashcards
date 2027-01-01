"""An episode transcribed again, for one from before each word's time was kept (transcripts.py)."""

import asyncio

import pytest
from fastapi.testclient import TestClient
from franki_speech.transcribe import Phrase, TranscribeFailed, Transcription, Word, cost_usd
from test_own_text import AUTH, NOW, Translator, settle
from test_recut import CUES, EPISODE, FEED, OLD, PHRASE
from test_video import engine

from franki_reader import podcast_store, store
from franki_reader.app import create_app
from franki_reader.engine import Engine, NotAvailable, Retranslating
from franki_reader.transcripts import Transcripts
from franki_reader.video import lines_of

SAID = ("ที่", "ชายหาด", "มี", "คน", "ไทย", "เยอะเยอะ", "มาก")


def heard(times: int = 6, gap_ms: int = 2000) -> Transcription:
    """`PHRASE` said `times` times, a word every 200 ms."""
    phrases = []
    for i in range(times):
        start = i * gap_ms
        words = tuple(Word(start + n * 200, start + n * 200 + 200, w) for n, w in enumerate(SAID))
        phrases.append(Phrase(start, words[-1].end_ms, PHRASE, words))
    return Transcription(times * gap_ms, tuple(phrases))


class Azure:
    """Azure's transcription, held until it's let go, to look at the text meanwhile."""

    def __init__(self, found: Transcription | TranscribeFailed | ValueError) -> None:
        self.found = found
        self.asked: list[tuple[str, str]] = []
        self.called = asyncio.Event()
        self.go = asyncio.Event()

    async def __call__(self, audio_url: str, locale: str) -> Transcription:
        self.asked.append((audio_url, locale))
        self.called.set()
        await self.go.wait()
        if isinstance(self.found, Exception):
            raise self.found
        return self.found


async def added(e: Engine) -> int:
    """An episode on the shelf as they were before: its transcript kept with no word times."""
    podcast_store.keep_transcript(e.conn, FEED.url, "3", CUES, CUES, 0.2, NOW)
    e.conn.execute("UPDATE podcast_transcripts SET words = NULL")
    text_id = e.add_podcast("th", FEED, EPISODE, OLD)
    await settle(e)
    return text_id


async def finish(e: Engine, t: Transcripts) -> None:
    while t._tasks:
        await asyncio.gather(*list(t._tasks))
        await asyncio.sleep(0)
    await settle(e)


def text_of(e: Engine, text_id: int) -> store.StoredText:
    text = store.get_text(e.conn, text_id)
    assert text is not None
    return text


def test_it_replaces_the_transcript_cuts_the_lines_and_translates_them() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        text_id = await added(e)
        azure = Azure(heard())
        t = Transcripts(e, azure)
        before = text_of(e, text_id)
        usd = t.again_usd(before)
        # Azure's part and the translation's.
        assert usd is not None and usd >= round(cost_usd(12), 2)
        assert t.again_state(before) == {"transcribe_again_usd": usd}

        t.start_again(text_id)
        await asyncio.wait_for(azure.called.wait(), 5)
        assert azure.asked == [("https://cdn.example.com/a.mp3", "th-TH")]
        assert t.again_state(before)["transcribing_again"] is True
        # It can still be read, and isn't paid for or translated twice meanwhile.
        assert [ln.text for ln in text_of(e, text_id).lines] == [ln.text for ln in before.lines]
        with pytest.raises(Retranslating, match="already being transcribed"):
            t.start_again(text_id)
        with pytest.raises(Retranslating, match="being transcribed again"):
            e.retranslate(text_id)

        azure.go.set()
        await finish(e, t)
        after = text_of(e, text_id)
        cues = podcast_store.transcript(e.conn, FEED.url, "3")
        assert cues is not None and [c.text for c in cues[: len(SAID)]] == list(SAID)
        assert [ln.text for ln in after.lines] == [c.text for c in lines_of(cues, "th")]
        assert [ln.text for ln in after.lines] != [ln.text for ln in before.lines]
        assert all(ln.english for ln in after.lines)
        # Nothing left to gain, so it isn't offered, and a page from before is refused.
        assert t.again_state(after) == {}
        with pytest.raises(Retranslating, match="exact times"):
            t.start_again(text_id)
        assert len(azure.asked) == 1
        paid = e.conn.execute("SELECT cost_usd FROM call_costs WHERE feature = 'transcribe'")
        assert paid.fetchall() == [(cost_usd(12),)]

    asyncio.run(scenario())


def test_lines_that_come_out_the_same_arent_translated_again() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        azure = Azure(heard())
        azure.go.set()
        t = Transcripts(e, azure)
        text_id = await added(e)
        t.start_again(text_id)
        await finish(e, t)
        asked = len(translator.asked)
        e.conn.execute("UPDATE podcast_transcripts SET words = NULL")
        t.start_again(text_id)
        await finish(e, t)
        assert len(translator.asked) == asked
        assert all(ln.english for ln in text_of(e, text_id).lines)

    asyncio.run(scenario())


@pytest.mark.parametrize(
    ("error", "said"),
    [
        (TranscribeFailed("Azure is busy. Try again in a minute."), "Azure is busy."),
        (ValueError("odd"), "Couldn't transcribe the episode. Try again (ValueError)."),
    ],
)
def test_one_that_fails_says_why_and_changes_nothing(
    error: TranscribeFailed | ValueError, said: str
) -> None:
    e = engine(Translator())

    async def scenario() -> None:
        text_id = await added(e)
        before = text_of(e, text_id)
        azure = Azure(error)
        azure.go.set()
        t = Transcripts(e, azure)
        t.start_again(text_id)
        await finish(e, t)
        state = t.again_state(before)
        assert str(state["transcribe_error"]).startswith(said)
        # Offered again, and the reason goes once it's tried.
        assert "transcribing_again" not in state and "transcribe_again_usd" in state
        assert [ln.english for ln in text_of(e, text_id).lines] == [
            ln.english for ln in before.lines
        ]
        assert podcast_store.transcript(e.conn, FEED.url, "3") == CUES
        azure.found = heard()
        t.start_again(text_id)
        assert "transcribe_error" not in t.again_state(before)
        await finish(e, t)

    asyncio.run(scenario())


def test_it_isnt_offered_where_theres_nothing_to_gain() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        t = Transcripts(e, Azure(heard()))
        # With its show's own transcript, which isn't kept.
        text_id = e.add_podcast("th", FEED, EPISODE, OLD)
        with pytest.raises(KeyError):
            t.start_again(text_id)
        await settle(e)
        assert t.again_state(text_of(e, text_id)) == {}
        with pytest.raises(KeyError):
            t.start_again(text_id)
        # Transcribed, and without a Claude key to translate what changes.
        podcast_store.keep_transcript(e.conn, FEED.url, "3", CUES, CUES, 0.2, NOW)
        e.conn.execute("UPDATE podcast_transcripts SET words = NULL")
        assert t.again_usd(text_of(e, text_id)) is not None
        e.write_translation = None
        assert t.again_usd(text_of(e, text_id)) is None
        with pytest.raises(NotAvailable):
            t.start_again(text_id)

    asyncio.run(scenario())


def test_the_app_asks_for_it_and_reads_how_its_going() -> None:
    e = engine(Translator())
    text_id = asyncio.run(added(e))

    async def transcribe(audio_url: str, locale: str) -> Transcription:
        return heard()

    at = f"/api/texts/{text_id}"
    with TestClient(create_app(e, "open sesame", None)) as c:
        assert "transcribe_again_usd" not in c.get(at, headers=AUTH).json()
        assert c.post(f"{at}/transcribe-again", headers=AUTH).status_code == 503
    with TestClient(create_app(e, "open sesame", None, transcribe=transcribe)) as c:
        assert "transcribe_again_usd" in c.get(at, headers=AUTH).json()
        assert c.post(f"{at}/transcribe-again").status_code == 401
        assert c.post("/api/texts/999/transcribe-again", headers=AUTH).status_code == 404
        assert c.post(f"{at}/transcribe-again", headers=AUTH).status_code == 202
        for _ in range(200):
            got = c.get(at, headers=AUTH).json()
            if "transcribing_again" not in got and "retranslating" not in got:
                break
        assert "transcribe_again_usd" not in got and "transcribe_error" not in got
        # Each word with when it's said, from where its line starts.
        assert all("time" in w for w in got["lines"][0]["words"] if w["status"] is not None)
        assert c.post(f"{at}/transcribe-again", headers=AUTH).status_code == 409
