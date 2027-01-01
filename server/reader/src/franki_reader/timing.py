"""When each of a line's words is spoken, for the reader to follow along with the audio.

Azure reports the words as its voice split them (`WordMark`), which needn't be how the line is
split here. In Thai it reports a whole run of text between spaces as one word, so one of its words
can be several of ours (ต้นกำลังร้องไห้ for ต้น|กำลัง|ร้องไห้), and a word of ours can also be two of
its (ชายหาด for ชาย|หาด). Each of its words is found in the line's text, in order, and its time is
shared out over its letters, so a word here takes the stretch of every one of Azure's it overlaps
that its own letters account for: a run of three words lights up one word at a time, not all at
once. Only letters and digits count, not Thai's vowel and tone marks written above and below
(unicode category M), since those don't lengthen the word much; it's an estimate within the run,
Azure giving no finer time. A word Azure reported that can't be found (a respelling in the SSML, a
number it read out) is skipped; the words around it still have their times.

A podcast episode's words are timed the same way from what Azure heard in it (`add_heard_times`).
"""

from __future__ import annotations

import unicodedata
from bisect import bisect_left, bisect_right
from collections.abc import Sequence
from typing import Any

from franki_speech import WordMark, unspelled

from franki_reader.video import Cue

# Left in a word a voice reports by older recordings (a respelling once joined its syllables with it).
_ZWSP = "\u200b"
# How many characters on a word is looked for, so one that isn't in the text isn't found far along it,
# taking the words in between with it.
_REACH = 200
# The longest stretch of an episode shared out over its words by letters. Over more than this the
# wrong word would be lit.
MAX_SHARED_MS = 5000


def word_times(pieces: list[str], marks: list[WordMark]) -> list[tuple[int, int] | None]:
    """For each piece of a line (its words, spaces and punctuation, in order), when it starts and
    ends in the line's audio in milliseconds, or None when no spoken word falls on it."""
    pieces = [unicodedata.normalize("NFC", p) for p in pieces]
    text = "".join(pieces)
    found: list[tuple[int, int, WordMark]] = []
    at = 0
    for mark in marks:
        word = unicodedata.normalize("NFC", unspelled(mark.text.replace(_ZWSP, ""))).strip()
        if not word:
            continue
        i = text.find(word, at, at + len(word) + _REACH)
        if i < 0:
            continue
        found.append((i, i + len(word), mark))
        at = i + len(word)
    starts = [s for s, _, _ in found]
    ends = [e for _, e, _ in found]
    out: list[tuple[int, int] | None] = []
    start = 0
    for piece in pieces:
        end = start + len(piece)
        over = (
            [
                _share(text, s, e, m, start, end)
                for s, e, m in found[bisect_right(ends, start) : bisect_left(starts, end)]
            ]
            if piece.strip()
            else []
        )
        out.append((min(t[0] for t in over), max(t[1] for t in over)) if over else None)
        start = end
    return out


def _weight(text: str) -> int:
    """How many of `text`'s characters take time to say: letters and digits, not marks."""
    return sum(1 for ch in text if unicodedata.category(ch)[0] in "LN")


def _share(text: str, s: int, e: int, mark: WordMark, start: int, end: int) -> tuple[int, int]:
    """The part of `mark`'s time (spoken as `text[s:e]`) that falls on `text[start:end]`, shared
    out by letters."""
    whole = _weight(text[s:e])
    if not whole:
        return mark.start, mark.end
    a, b = max(s, start), min(e, end)
    before = _weight(text[s:a])
    through = before + _weight(text[a:b])
    span = mark.end - mark.start
    return mark.start + round(span * before / whole), mark.start + round(span * through / whole)


def add_times(words: list[dict[str, Any]], marks: list[WordMark] | None) -> None:
    """Gives each word of a rendered line (reader.render) its `time`, `[start, end]` in
    milliseconds into the line's audio, where it has one. Spaces and punctuation get none."""
    if not marks:
        return
    for word, time in zip(words, word_times([w["text"] for w in words], marks), strict=True):
        if time is not None and word["status"] is not None:
            word["time"] = list(time)


def _closed_up(text: str) -> str:
    """`text` with no spaces: lines are joined and cut without regard to the spaces between cues."""
    return "".join(text.replace(_ZWSP, "").split())


def add_heard_times(
    lines: list[dict[str, Any]], times: Sequence[tuple[int, int]], heard: Sequence[Cue]
) -> None:
    """Gives the words of an episode's rendered lines their `time`, in milliseconds from where their
    line starts, from the words Azure heard in the episode (podcast_store.words). `times` is when
    each line starts and ends in the episode. A line gets them only when every word in it has one,
    and none was worked out from too long a stretch: the app then lights the line alone."""
    if not heard:
        return
    marks = [WordMark(_closed_up(c.text), c.start_ms, c.end_ms) for c in heard]
    rough = [c for c in heard if c.end_ms - c.start_ms > MAX_SHARED_MS]
    found = word_times([_closed_up(w["text"]) for line in lines for w in line["words"]], marks)
    at = 0
    for line, (start, end) in zip(lines, times, strict=True):
        words = line["words"]
        said = [
            (word, time)
            for word, time in zip(words, found[at : at + len(words)], strict=True)
            if word["status"] is not None
        ]
        at += len(words)
        if any(c.start_ms < end and c.end_ms > start for c in rough):
            continue
        if all(time is not None for _, time in said):
            for word, time in said:
                if time is not None:
                    word["time"] = [max(0, t - start) for t in time]
