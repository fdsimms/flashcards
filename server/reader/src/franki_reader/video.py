"""Videos (docs/read-and-listen/architecture.md, "Videos"): a YouTube video's subtitles in the
language, read as a text while the video plays. The app turns this on in Settings (off until then).

The phone reads the subtitles from YouTube itself (src/reader/youtubeCaptions.ts) and sends them
with the link: YouTube refuses a server's address, so the server never contacts YouTube. Subtitles
the channel wrote are used first, YouTube's automatic ones only when there are none, and the text
says which. Each cue becomes a line with its times, except that cues too short to read alone (an
automatic subtitle's fragments) are joined until a line is long enough or a sentence ends. Thai
cues are always run together and cut between words (`_thai_lines`). Nothing
here grades a card or writes the collection.
"""

import html
import re
from bisect import bisect_left, bisect_right
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from itertools import accumulate

from pythainlp.tokenize import word_tokenize

from franki_reader.languages import Code

# The longest video added at once, in seconds of subtitles: a long talk. Longer is refused.
MAX_SECONDS = 60 * 60
# A line shorter than this, not ending a sentence, takes the next cue too.
MIN_LINE_CHARS = 40
# Nor does a joined line grow past this.
MAX_LINE_CHARS = 140
# Japanese packs more into a character. Thai lines are not joined by this: see `_thai_lines`.
_MIN_LINE_CHARS = {"ja": 14}
_MAX_LINE_CHARS = {"th": 70, "ja": 60}
# A Thai line ends at the longest pause in it, if it's at least this long (`_thai_cut`), but not
# before this many characters, so a slow speaker's words don't each get a line.
PAUSE_MS = 250
MIN_THAI_LINE_CHARS = 25

# A video's id from the links people share: watch?v=, youtu.be/, /shorts/, /embed/, /live/, and
# the mobile and music sites; or an id on its own.
_ID = r"([A-Za-z0-9_-]{11})"
_LINKS = (
    re.compile(rf"^(?:https?://)?(?:www\.|m\.|music\.)?youtube\.com/watch\?(?:[^#]*&)?v={_ID}"),
    re.compile(rf"^(?:https?://)?(?:www\.|m\.)?youtube\.com/(?:shorts|embed|live|v)/{_ID}"),
    re.compile(rf"^(?:https?://)?youtu\.be/{_ID}"),
    re.compile(rf"^{_ID}$"),
)
# Sound cues and speaker marks automatic and some written subtitles carry: [Music], (laughs), ♪, >>.
# A `>>` also marks where a different person starts speaking, which `timed` keeps (`Cue.turn`).
_NOISE = re.compile(r"\[[^\]]*\]|\([^)]*\)|[♪♫]+|^\s*>>\s*|\s>>\s")
_TAGS = re.compile(r"<[^>]*>")
_LINK = re.compile(r"https?://\S+|www\.\S+")
# A video's description is told to the translator as context, so only its start is kept.
MAX_DESCRIPTION = 1_200
# The edges of a word written with spaces around it (an English one), and not a Thai one.
_SPACED_START = re.compile(r"[^\W\u0e00-\u0e7f]")
_SPACED_END = re.compile(r"[^\W\u0e00-\u0e7f][,;:]?$")
_THAI_BREAK = re.compile(r"[\s,;:]$")
_SENTENCE_END = re.compile(r"[.!?…。！？]['\"”’»)\]」』]*$")
# YouTube's codes for each language, the first the most usual. Norwegian is "no" as often as "nb".
_CODES: dict[Code, tuple[str, ...]] = {"nb": ("nb", "no", "nn")}


class VideoRefused(ValueError):
    """The video can't be added, and why, written for the learner."""


@dataclass(frozen=True)
class Cue:
    start_ms: int
    end_ms: int
    text: str
    # The subtitles say a different person starts speaking here (a `>>` before the words). Most
    # videos' subtitles, automatic ones above all, mark no one, so False doesn't mean the same voice.
    turn: bool = False


@dataclass(frozen=True)
class Captions:
    video_id: str
    title: str
    channel: str
    # YouTube's automatic subtitles rather than the channel's own.
    generated: bool
    cues: tuple[Cue, ...]
    # The start of the video's description, links taken out: context for translating it.
    description: str = ""
    # The day it was published, as YYYY-MM-DD; empty when the phone didn't send it.
    published: str = ""

    @property
    def seconds(self) -> int:
        return round(self.cues[-1].end_ms / 1000) if self.cues else 0


def video_id(link: str) -> str | None:
    """The video's id from a link someone shared or pasted, or None when it isn't a YouTube video's."""
    text = link.strip()
    for pattern in _LINKS:
        found = pattern.search(text)
        if found:
            return found.group(1)
    return None


def codes_for(language: Code) -> tuple[str, ...]:
    return _CODES.get(language, (language,))


def matches(code: str, language: Code) -> bool:
    """Whether YouTube's language code is the language's (es-419 is Spanish, pt-BR isn't Polish)."""
    base = code.split("-")[0].lower()
    return base in codes_for(language)


def clean_cue(text: str) -> str:
    """A cue's words: entities read, sound cues and speaker marks gone, on one line."""
    plain = html.unescape(text).replace("\n", " ")
    return " ".join(_NOISE.sub(" ", plain).split())


def timed(starts: Iterable[tuple[float, float, str]]) -> list[Cue]:
    """Cues from (start, duration, text) in seconds, in order, without empty ones. A cue ends when
    the next begins if that's sooner: a duration is how long it stays on screen, and automatic
    subtitles overlap. A `>>` inside a cue starts a cue of its own, marked as a new speaker's, with
    the cue's time shared out by length."""
    pieces: list[tuple[float, float, str, bool]] = []
    for start, duration, text in starts:
        parts = [(clean_cue(part), i > 0) for i, part in enumerate(text.split(">>"))]
        parts = [(words, turn) for words, turn in parts if words]
        total = sum(len(words) for words, _ in parts)
        at = start
        for words, turn in parts:
            share = max(duration, 0.0) * len(words) / total
            pieces.append((at, share, words, turn))
            at += share
    kept = sorted(pieces, key=lambda c: c[0])
    cues: list[Cue] = []
    for i, (start, duration, text, turn) in enumerate(kept):
        end = start + duration
        if i + 1 < len(kept):
            end = min(end, kept[i + 1][0]) if kept[i + 1][0] > start else end
        cues.append(Cue(round(start * 1000), round(max(end, start) * 1000), text, turn))
    return cues


# Where a long line is cut first: after a sentence's end, then after a comma, then at a space.
_SENTENCE_BREAK = re.compile(r"(?<=[.!?…。！？])['\"”’»)\]」』]*\s*")
_CLAUSE_BREAK = re.compile(r"(?<=[,;:、，；：])\s*")


def _pack(units: list[str], longest: int, gap: str) -> list[str]:
    """`units` joined into pieces of at most `longest` characters, in order."""
    pieces: list[str] = []
    for unit in units:
        if pieces and len(pieces[-1]) + len(gap) + len(unit) <= longest:
            pieces[-1] = f"{pieces[-1]}{gap}{unit}"
        else:
            pieces.append(unit)
    return pieces


def split_long(text: str, longest: int, gap: str) -> list[str]:
    """`text` as pieces of at most `longest` characters, cut after a sentence's end where there is
    one, else after a comma, else at a space, and a run with none of those at `longest`. A quote on
    a card and its clip are one line, so a transcript's paragraph-long segment is cut here."""
    if len(text) <= longest:
        return [text]
    for pattern in (_SENTENCE_BREAK, _CLAUSE_BREAK, re.compile(r"\s+")):
        units = [u for u in pattern.split(text) if u and u.strip()]
        if len(units) > 1:
            pieces: list[str] = []
            for piece in _pack(
                [u.strip() for u in units], longest, gap if pattern.pattern != r"\s+" else " "
            ):
                pieces.extend(split_long(piece, longest, gap) if len(piece) > longest else [piece])
            return pieces
    return [text[i : i + longest] for i in range(0, len(text), longest)]


def _cut(cue: Cue, longest: int, gap: str) -> list[Cue]:
    """`cue` as cues of at most `longest` characters, its time shared out by length and the new
    speaker's mark kept on the first."""
    pieces = split_long(cue.text, longest, gap)
    if len(pieces) == 1:
        return [cue]
    total = sum(len(p) for p in pieces)
    span = cue.end_ms - cue.start_ms
    cuts: list[Cue] = []
    at = 0
    for i, piece in enumerate(pieces):
        start = cue.start_ms + round(span * at / total)
        at += len(piece)
        end = cue.end_ms if i == len(pieces) - 1 else cue.start_ms + round(span * at / total)
        cuts.append(Cue(start, end, piece, cue.turn and i == 0))
    return cuts


@dataclass(frozen=True)
class _Run:
    """Cues run together as one text, with where in it each begins."""

    text: str
    cues: tuple[Cue, ...]
    begins: tuple[int, ...]

    def _time(self, cue: int, char: int) -> int:
        """When the cue had got as far as the character: its time is shared out by length."""
        c = self.cues[cue]
        share = min((char - self.begins[cue]) / max(len(c.text), 1), 1)
        return round(c.start_ms + (c.end_ms - c.start_ms) * share)

    def begun(self, char: int) -> int:
        """When the character starts to be said: exactly, where a cue begins with it."""
        return self._time(max(bisect_right(self.begins, char) - 1, 0), char)

    def done(self, char: int) -> int:
        """When everything before the character has been said: exactly, where a cue ends with it."""
        return self._time(max(bisect_left(self.begins, char) - 1, 0), char)

    def quiet_before(self, char: int) -> int | None:
        """How long nothing is said before a cue that begins at the character, or None when none does."""
        i = bisect_left(self.begins, char)
        if i == 0 or i == len(self.begins) or self.begins[i] != char:
            return None
        return max(0, self.cues[i].start_ms - self.cues[i - 1].end_ms)

    def line(self, start: int, end: int, turn: bool) -> Cue:
        """The characters from `start` up to `end` as a line, with any quiet after it left out."""
        text = self.text[start:end]
        begun = self.begun(start + len(text) - len(text.lstrip()))
        done = self.done(start + len(text.rstrip()))
        if end < len(self.text):
            done = min(done, self.begun(end))
        return Cue(begun, max(done, begun), text.strip(), turn)


def _run(cues: Sequence[Cue]) -> _Run:
    """Thai words are joined with no space, and one beside an English word or a number with one."""
    text = ""
    begins: list[int] = []
    for cue in cues:
        if text and (_SPACED_END.search(text) or _SPACED_START.match(cue.text)):
            text += " "
        begins.append(len(text))
        text += cue.text
    return _Run(text, tuple(cues), tuple(begins))


def _thai_cut(run: _Run, start: int, ends: Sequence[int], longest: int) -> int:
    """Where the line that begins at `start` ends, from `ends`, where a word does: after a sentence,
    else at the longest pause, else where a cue begins, so the next line's start is known, else at a
    written space or a comma, and else after the last word that fits. Of places as good as each
    other it's the last, a cue that begins after a space or a comma before one that doesn't."""
    last = start
    while last < len(run.text) and run.text[last].isspace():
        last += 1
    last += longest
    while last < len(run.text) and run.text[last].isspace():
        last += 1

    def rank(end: int) -> tuple[int, int, int]:
        said = run.text[start:end].strip()
        if _SENTENCE_END.search(said):
            return 5, 0, end
        if len(said) < MIN_THAI_LINE_CHARS:
            return 0, 0, end
        quiet = run.quiet_before(end)
        if quiet is not None and quiet >= PAUSE_MS:
            return 4, quiet, end
        # A space inside English says nothing about the Thai around it.
        written = _THAI_BREAK.search(run.text[start:end]) and not (
            _SPACED_END.search(said) and _SPACED_START.match(run.text[end:])
        )
        return (2 if quiet is not None else 0) + (1 if written else 0), 0, end

    fit = ends[bisect_right(ends, start) : bisect_right(ends, last)]
    return max(fit, key=rank) if fit else last


def _thai_lines(cues: Iterable[Cue], longest: int) -> list[Cue]:
    """Thai cues as lines. Thai has no spaces or usually any punctuation, and a subtitle cue ends
    where the timing says (an automatic one in the middle of วันอังคาร, Tuesday), so a cue's edge
    alone says nothing about where a phrase ends. Cues are run together until a sentence ends or a
    new speaker starts, and the run is cut between words (`_thai_cut`), at a pause or where a cue
    begins when it can be: a line that begins there starts exactly when it's said, and one that
    begins inside a cue starts at a guess, which played from the middle of a word."""
    runs: list[list[Cue]] = []
    for cue in cues:
        if runs and not cue.turn and not _SENTENCE_END.search(runs[-1][-1].text):
            runs[-1].append(cue)
        else:
            runs.append([cue])
    lines: list[Cue] = []
    for together in runs:
        run = _run(together)
        ends = list(accumulate(len(w) for w in word_tokenize(run.text, engine="newmm")))
        start = 0
        while start < len(run.text):
            rest = run.text[start:]
            end = start + len(rest)
            if len(rest.strip()) > longest:
                end = _thai_cut(run, start, ends, longest)
            if run.text[start:end].strip():
                lines.append(run.line(start, end, together[0].turn and start == 0))
            start = end
    return lines


def lines_of(cues: Iterable[Cue], language: Code) -> list[Cue]:
    """The cues as lines to read: a cue too short to read alone, and not ending a sentence, is
    joined with the next, up to a longest line, unless the next is a new speaker's. A cue longer
    than that is cut into lines of at most that length (`split_long`). Japanese is joined with no
    space. Thai is run together and cut between words (`_thai_lines`)."""
    shortest = _MIN_LINE_CHARS.get(language, MIN_LINE_CHARS)
    longest = _MAX_LINE_CHARS.get(language, MAX_LINE_CHARS)
    if language == "th":
        return _thai_lines(cues, longest)
    gap = "" if language == "ja" else " "
    lines: list[Cue] = []
    for cue in cues:
        last = lines[-1] if lines else None
        if (
            last is not None
            and not cue.turn
            and len(last.text) < shortest
            and not _SENTENCE_END.search(last.text)
            and len(last.text) + len(cue.text) + len(gap) <= longest
        ):
            lines[-1] = Cue(
                last.start_ms,
                max(last.end_ms, cue.end_ms),
                f"{last.text}{gap}{cue.text}",
                last.turn,
            )
        else:
            lines.extend(_cut(cue, longest, gap))
    return lines


def checked(captions: Captions) -> Captions:
    """The captions as lines, or `VideoRefused` saying why the video can't be added."""
    if not captions.cues:
        raise VideoRefused("This video's subtitles have no words in them.")
    if captions.seconds > MAX_SECONDS:
        minutes = captions.seconds // 60
        raise VideoRefused(
            f"This video is {minutes} minutes long, and videos up to {MAX_SECONDS // 60} minutes"
            " can be added. Try a shorter one."
        )
    return captions


def describe(description: str) -> str:
    """The start of a description as plain words: markup (a podcast feed's is HTML) and links (which
    fill most of one) taken out."""
    plain = _TAGS.sub(" ", html.unescape(description))
    words = re.sub(r" ([.,;:!?])", r"\1", " ".join(_LINK.sub(" ", plain).split()))
    return words if len(words) <= MAX_DESCRIPTION else words[:MAX_DESCRIPTION].rstrip() + "…"


def published_day(text: str) -> str:
    """The YYYY-MM-DD at the start of a date YouTube gave, or '' when it isn't one."""
    found = re.match(r"\d{4}-\d{2}-\d{2}", text.strip())
    return found.group(0) if found else ""


def from_phone(
    video: str,
    title: str,
    channel: str,
    generated: bool,
    cues: Iterable[tuple[float, float, str]],
    description: str = "",
    published: str = "",
) -> Captions:
    """The subtitles the phone read from YouTube as `Captions`. Cue text arrives as YouTube wrote it,
    entities and any <i> marks included, so it's read here the way a cue always is."""
    plain = (
        (start, duration, _TAGS.sub("", html.unescape(text))) for start, duration, text in cues
    )
    return Captions(
        video,
        title.strip() or "A video",
        channel.strip(),
        generated,
        tuple(timed(plain)),
        describe(description),
        published_day(published),
    )
