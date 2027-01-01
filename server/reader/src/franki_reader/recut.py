"""An episode's lines cut again from the transcript Azure made of it, when it's translated again.

A Thai episode added before 1 January 2027 has lines that start at a guess, so playing one could
begin in the middle of a word (video.lines_of). Its transcript is kept with the times Azure measured
(podcast_store.py), so its lines can be cut as they are now without paying Azure again. Their
English is written again either way. A video's subtitles and a show's own transcript aren't kept, so
those texts keep their lines."""

import json
import sqlite3
from difflib import SequenceMatcher

from franki_reader import podcast_store, video
from franki_reader.generator import Line
from franki_reader.store import StoredText

# What has been asked about a line of a text, by the line's number, and whether it cost anything.
_ABOUT_LINES = {
    "explanations": True,
    "phrase_explanations": True,
    "form_explanations": True,
    "phrase_chats": False,
}


def recut(conn: sqlite3.Connection, text: StoredText) -> bool:
    """Cuts the text's lines again, and says whether any changed. A line that is as it was keeps
    its English and what was asked about it. What was asked about one that is gone goes with it, and
    what that cost is added to the text's own."""
    episode = podcast_store.of(conn, text.id)
    if episode is None:
        return False
    cues = podcast_store.transcript(conn, episode.feed, episode.guid)
    if not cues:
        return False
    cut = video.lines_of(cues, text.language)
    before = [line.text for line in text.lines]
    after = [c.text for c in cut]
    times = tuple((c.start_ms, c.end_ms) for c in cut)
    if before == after and times == episode.times:
        return False
    same = {
        block.a + i: block.b + i
        for block in SequenceMatcher(None, before, after, autojunk=False).get_matching_blocks()
        for i in range(block.size)
    }
    english = {new: text.lines[old].english for old, new in same.items()}
    lines = [Line("N", words, english.get(i, "")) for i, words in enumerate(after)]
    meanings = {same[n]: own for n, own in text.line_meanings.items() if n in same}
    with conn:
        conn.execute(
            "UPDATE podcast_texts SET times = ? WHERE text_id = ?",
            (json.dumps([list(t) for t in times]), text.id),
        )
        if before == after:
            return False
        conn.execute(
            "UPDATE texts SET lines = ?, line_meanings = ?, own_done = 0, own_tries = 0 WHERE id = ?",
            (
                json.dumps([line.__dict__ for line in lines], ensure_ascii=False),
                json.dumps(meanings, ensure_ascii=False),
                text.id,
            ),
        )
        for table, costs in _ABOUT_LINES.items():
            # Set aside below zero first, so no row lands on a number another still has.
            conn.execute(f"UPDATE {table} SET line = -1 - line WHERE text_id = ?", (text.id,))
            conn.executemany(
                f"UPDATE {table} SET line = ? WHERE text_id = ? AND line = ?",
                [(new, text.id, -1 - old) for old, new in same.items()],
            )
            if costs:
                conn.execute(
                    "UPDATE texts SET cost_usd = cost_usd + (SELECT COALESCE(SUM(cost_usd), 0)"
                    f" FROM {table} WHERE text_id = ? AND line < 0) WHERE id = ?",
                    (text.id, text.id),
                )
            conn.execute(f"DELETE FROM {table} WHERE text_id = ? AND line < 0", (text.id,))
    return True
