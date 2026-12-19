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
from collections.abc import Iterable
from dataclasses import dataclass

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


def _cut_at_words(text: str, longest: int) -> list[str]:
    """Thai `text` as pieces of at most `longest` characters, cut only between words (a run of
    spaces is dropped at a cut). A single word longer than `longest` is cut inside, as nothing else
    can be."""
    pieces: list[str] = []
    current = ""
    for token in word_tokenize(text, engine="newmm"):
        if current and len(current) + len(token) > longest:
            pieces.append(current.strip())
            current = ""
        current += token
        while len(current) > longest:
            pieces.append(current[:longest].strip())
            current = current[longest:]
    pieces.append(current.strip())
    return [p for p in pieces if p]


def split_long(text: str, longest: int, gap: str, thai: bool = False) -> list[str]:
    """`text` as pieces of at most `longest` characters, cut after a sentence's end where there is
    one, else after a comma, else at a space, and a run with none of those between Thai words, or
    at `longest` in other languages. A quote on a card and its clip are one line, so a transcript's
    paragraph-long segment is cut here."""
    if len(text) <= longest:
        return [text]
    for pattern in (_SENTENCE_BREAK, _CLAUSE_BREAK, re.compile(r"\s+")):
        units = [u for u in pattern.split(text) if u and u.strip()]
        if len(units) > 1:
            pieces: list[str] = []
            for piece in _pack(
                [u.strip() for u in units], longest, gap if pattern.pattern != r"\s+" else " "
            ):
                pieces.extend(
                    split_long(piece, longest, gap, thai) if len(piece) > longest else [piece]
                )
            return pieces
    if thai:
        return _cut_at_words(text, longest)
    return [text[i : i + longest] for i in range(0, len(text), longest)]


def _cut(cue: Cue, longest: int, gap: str, language: Code) -> list[Cue]:
    """`cue` as cues of at most `longest` characters, its time shared out by length and the new
    speaker's mark kept on the first."""
    pieces = split_long(cue.text, longest, gap, language == "th")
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


def _thai_lines(cues: Iterable[Cue], longest: int) -> list[Cue]:
    """Thai cues as lines. Thai has no spaces or usually any punctuation, and a subtitle cue ends
    where the timing says (an automatic one in the middle of วันอังคาร, Tuesday), so a cue's edge
    says nothing about where a phrase ends. Cues are run together until a sentence ends or a new
    speaker starts, and the run is cut between words at `longest` (`_cut_at_words`). Each line
    starts when its first word was said: the time inside a cue is shared out by length."""
    runs: list[list[Cue]] = []
    for cue in cues:
        if runs and not cue.turn and not _SENTENCE_END.search(runs[-1][-1].text):
            runs[-1].append(cue)
        else:
            runs.append([cue])
    lines: list[Cue] = []
    for run in runs:
        text = "".join(c.text for c in run)
        pieces = split_long(text, longest, "", True)
        offsets = [0]
        for c in run:
            offsets.append(offsets[-1] + len(c.text))

        def time_at(char: int, run: list[Cue] = run, offsets: list[int] = offsets) -> int:
            i = max(j for j in range(len(run)) if offsets[j] <= char or j == 0)
            span = max(offsets[i + 1] - offsets[i], 1)
            share = min(max(char - offsets[i], 0), span) / span
            return round(run[i].start_ms + (run[i].end_ms - run[i].start_ms) * share)

        at = 0
        starts: list[int] = []
        for piece in pieces:
            at = text.index(piece, at)
            starts.append(at)
            at += len(piece)
        for k, piece in enumerate(pieces):
            start = run[0].start_ms if k == 0 else time_at(starts[k])
            end = run[-1].end_ms if k == len(pieces) - 1 else time_at(starts[k + 1])
            lines.append(Cue(start, max(end, start), piece, run[0].turn and k == 0))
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
            lines.extend(_cut(cue, longest, gap, language))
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
