"""An episode's lines cut again from its kept transcript when it's translated again (recut.py)."""

import asyncio

from test_own_text import NOW, Translator, settle
from test_video import engine

from franki_reader import podcast, podcast_store, store, video
from franki_reader.recut import recut
from franki_reader.video import Cue

EPISODE = podcast.Episode(
    "3", "Summer on the beach", NOW, 12, "https://cdn.example.com/a.mp3", None
)
FEED = podcast.Feed("https://feeds.example.com/a.xml", "A show", "A host", "", (EPISODE,))
PHRASE = "ที่ชายหาดมีคนไทยเยอะเยอะมาก"
CUES = [Cue(i * 2000, i * 2000 + 2000, PHRASE) for i in range(6)]
# As they were cut: at the most that fits, wherever in a cue that is.
OLD = [Cue(0, 4700, PHRASE * 2 + "ที่ชายหาด"), Cue(4700, 12_000, "มีคนไทยเยอะเยอะมาก" + PHRASE * 3)]


def test_translating_an_episode_again_cuts_its_lines_where_they_are_said() -> None:
    translator = Translator()
    e = engine(translator)

    async def scenario() -> None:
        podcast_store.keep_transcript(e.conn, FEED.url, "3", CUES, CUES, 0.2, NOW)
        text_id = e.add_podcast("th", FEED, EPISODE, [*CUES[:2], OLD[1]])
        await settle(e)
        before = store.get_text(e.conn, text_id)
        assert before is not None and before.lines[0].text == PHRASE * 2
        for line in (0, 1):
            store.save_explanation(e.conn, text_id, line, False, [], NOW, 0.5)
        cost = e.conn.execute("SELECT cost_usd FROM texts WHERE id = ?", (text_id,)).fetchone()[0]

        e.retranslate(text_id)
        cut = store.get_text(e.conn, text_id)
        assert cut is not None and [ln.text for ln in cut.lines] == [PHRASE * 2] * 3
        # The line that is as it was has its English until it's translated.
        assert [ln.english for ln in cut.lines] == ["English 0", "", ""]
        assert e.retranslation(text_id) == (0, 3)
        kept = podcast_store.of(e.conn, text_id)
        assert kept is not None and kept.times == ((0, 4000), (4000, 8000), (8000, 12_000))
        # What was asked about a line that's gone goes, and its cost stays in the text's.
        asked = e.conn.execute("SELECT line FROM explanations WHERE text_id = ?", (text_id,))
        assert asked.fetchall() == [(0,)]
        after = e.conn.execute("SELECT cost_usd FROM texts WHERE id = ?", (text_id,)).fetchone()[0]
        assert round(after - cost, 6) == 0.5

        await settle(e)
        done = store.get_text(e.conn, text_id)
        assert done is not None and all(ln.english for ln in done.lines)
        assert store.untranslated_own_texts(e.conn, 3) == []
        # Cut as it is now: nothing to do the next time.
        assert recut(e.conn, done) is False

    asyncio.run(scenario())


def test_an_episode_with_its_shows_own_transcript_keeps_its_lines() -> None:
    e = engine(Translator())

    async def scenario() -> None:
        text_id = e.add_podcast("th", FEED, EPISODE, OLD)
        await settle(e)
        text = store.get_text(e.conn, text_id)
        assert text is not None and recut(e.conn, text) is False
        assert [ln.text for ln in text.lines] == [c.text for c in video.lines_of(OLD, "th")]

    asyncio.run(scenario())
