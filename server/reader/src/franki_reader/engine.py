"""What the API does, apart from HTTP: serve a ready text, write one in the background when none is
ready, keep the shelf and the running stories topped up, and log readings
(docs/read-and-listen/architecture.md, Hosting, Shelf and Stories).

The shelf is the texts written and not yet read in the language being read. Nothing fills it on its
own: a text is written only when asked for (a typed topic, "Surprise me", a practice text), and each
running story's next episode is written once its last one is read.

Writing a text takes up to a minute or more (three attempts, then audio), longer than an iPhone
waits on one request, so `/next` never waits for it: `next_text` returns a ready text or starts a
background write and returns None, and the app asks again. A write that fails is reported to the
next request for that topic, once, and keeps the background top-up off that topic for
`FAILURE_COOLDOWN`, so a topic that keeps missing the floor doesn't keep spending.

Everything outside the process is injected: the model (`ask_for`), Anki (`read_deck`), WaniKani
(`read_wanikani`), text to speech, the clock and the random source. Any of them can be missing, and the engine says which.
"""

import asyncio
import logging
import random
import sqlite3
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta, tzinfo
from pathlib import Path
from typing import Any, Literal
from typing import cast as typed

from franki_speech import Part

from franki_reader import (
    ai_ipa,
    book_store,
    by_ear,
    cast,
    character_asks,
    comprehension,
    course_unit,
    editor,
    exposure,
    form_primers,
    forms,
    grammar,
    journal_store,
    level_store,
    meanings,
    own_text,
    podcast,
    podcast_store,
    question_editor,
    rotation,
    season_plan,
    store,
    video,
    video_store,
    written_points,
    xray_spellings,
)
from franki_reader.ai_ipa import Wanted as IpaWanted
from franki_reader.coverage import MINIMUM, Checker, Coverage, check, line_names, parse_line
from franki_reader.difficulty import Difficulty, after_reading, nearest_floor
from franki_reader.gender import full_voices, voice_for
from franki_reader.generator import (
    MODEL,
    PRACTICE_WORDS,
    STORY_EFFORT,
    STORY_ENDING_LINES,
    STORY_ENDINGS,
    STORY_RECAPS,
    Ask,
    Form,
    Generated,
    GenerationFailed,
    Line,
    StoryContext,
    TextModel,
    TextRequest,
    Usage,
    drop_reasons,
    generate,
    name_spellings,
)
from franki_reader.genre import Genre
from franki_reader.languages import LANGUAGES, SPEAKING_LANGUAGES, Code
from franki_reader.level import Level, known_words, level
from franki_reader.lexicon import Entry, GrammarCardStage, ReadDeck, clean, lexicon_from
from franki_reader.meanings import Wanted
from franki_reader.met import MET_WINDOW_DAYS, PastReading, pick_met
from franki_reader.once import Once
from franki_reader.reader import lemma_for
from franki_reader.recognition import measure
from franki_reader.store import Reading, Reason, StoredText, Story, Topic
from franki_reader.stretch import STRETCH_CHOICES, pick_stretch, waiting
from franki_reader.study_day import DEFAULT_ROLLOVER, study_day, study_day_start
from franki_reader.tts import (
    DEFAULT_VOICES,
    SLOW_RATE,
    AudioCache,
    Synthesize,
    SynthesizeParts,
    TtsFailed,
    billed_chars,
)
from franki_reader.wanikani import ReadWaniKani, as_entries

FAILURE_COOLDOWN = timedelta(minutes=30)
# How far back the text before this one can be for its check to count with this one's.
CHECK_WINDOW = timedelta(days=7)
# How many of the newest finished texts are looked through for ones to hear again.
BACKFILL_TEXTS = 30  # how many recent texts a pass looks through for words with no meaning
BACKFILL_FORMS = 3  # how many of them a pass picks word forms for (one Claude call each)
# How many times in a row a pasted text's part is sent to be translated and gets nowhere, its first run
# included, before it's left as it is (retry_own_translations).
OWN_TRANSLATION_TRIES = 3
# Every attempt was under 85% known words (coverage.MINIMUM), too far off to show.
MISSED_FLOOR = (
    "Couldn't write a text that fits your words this time. Try again or pick another topic."
)

TopicState = Literal["ready", "writing", "failed", "idle"]
# What a text being written is doing, in order: the draft (with its checks against the deck and
# any rewrites), then the translations and word details, then the voices. The app shows these as
# the steps of its "making" card, so each is a phase the job really goes through.
TextStage = Literal["writing", "translating", "recording"]

log = logging.getLogger(__name__)


class Retranslating(Exception):
    """A text is already being translated again; the message says so, for the app to show."""


class NotAvailable(Exception):
    """Something the request needs isn't set up yet, or the last write for this topic failed. The
    message says what, for the app to show."""


class NotFound(Exception):
    """No topic or text with that id."""


@dataclass
class _Failure:
    at: datetime
    message: str
    reported: bool = False


# A topic, a language, and the words a text was asked to practice ("" for the queue's own texts).
_Key = tuple[int, Code, str]


@dataclass(frozen=True)
class Job:
    """One text to write. Only the topic, language and focus tell two writes apart (`key`); the
    rest is how this one is written."""

    topic_id: int
    language: Code
    focus: str = ""
    reason: Reason = ""
    form: Form | None = None  # None: the `form` setting
    model: TextModel = MODEL  # which model writes it (the shelf's "Written by")
    # Hand the model words reviewed today to use, rather than letting it choose ones that fit
    # (shelf "due").
    any_words: bool = False
    story_id: int | None = None
    # What really happened, for a text on the owner's own day (never part of `key`: an unread text
    # already written for the same words is served as it is).
    about: str = ""
    genre: Genre = "any"  # the kind of text asked for (genre.py); not part of `key`
    # The course unit a check text is for, by the app's id. A story's episode is given the unit under
    # way when it's written (`_unit_for`).
    unit: str = ""
    # What a timed text (reason "own") is made from, so the app shows it in the right row.
    watch: Literal["video", "podcast"] | None = None

    @property
    def key(self) -> _Key:
        return (self.topic_id, self.language, self.focus)


def focus_of(words: Iterable[str]) -> str:
    """The words a text is asked to practice, as one key: cleaned, without repeats, sorted."""
    return "\n".join(sorted({w for w in (clean(x) for x in words) if w}))


def _grammar_record(request: TextRequest) -> dict[str, list[str]]:
    return {
        "practice": list(request.practice),
        "avoid": list(request.avoid),
        "review": list(request.review),
    }


def utc_now() -> datetime:
    """The engine's clock: naive, in UTC, whatever the process's time zone. Every time the reader
    stores is in this form, as it was when the container ran in UTC. `TZ` (server/.env) is there for
    Anki, which decides the study day from the process's zone, and must not shift these."""
    return datetime.now(UTC).replace(tzinfo=None)


def _written_in(character: dict[str, Any]) -> str:
    """ " (written มะลิ)" after a character's name in the request, when the lines spell it so."""
    spellings = character.get("spellings") or []
    return f" (written {', '.join(spellings)})" if spellings else ""


class Engine:
    def __init__(
        self,
        conn: sqlite3.Connection,
        ask_for: Callable[..., Ask] | None,
        read_deck: ReadDeck | None,
        clock: Callable[[], datetime] = utc_now,
        rng: random.Random | None = None,
        synthesize: Synthesize | None = None,
        audio: AudioCache | None = None,
        voices: dict[str, str] | None = None,
        rollover: Callable[[], int] = lambda: DEFAULT_ROLLOVER,
        zone: tzinfo | None = None,
        write_meanings: meanings.WriteMeanings | None = None,
        read_wanikani: ReadWaniKani | None = None,
        write_questions: comprehension.WriteQuestions | None = None,
        check_questions: comprehension.CheckQuestions | None = None,
        edit_questions: question_editor.EditQuestions | None = None,
        write_asks: character_asks.WriteAsks | None = None,
        write_plan: season_plan.WritePlan | None = None,
        edit_text: editor.EditText | None = None,
        write_forms: forms.WriteForms | None = None,
        write_ipa: ai_ipa.WriteIpa | None = None,
        synthesize_parts: SynthesizeParts | None = None,
        write_point: written_points.WritePoint | None = None,
        write_translation: own_text.WriteTranslation | None = None,
        write_spellings: xray_spellings.WriteSpellings | None = None,
        grammar_cards: Callable[[Code], Mapping[str, GrammarCardStage] | None] | None = None,
    ) -> None:
        self.conn = conn
        self.ask_for = ask_for
        self.read_deck = read_deck
        # A course language's grammar cards as the deck was last read (collection.py), which its
        # grammar points follow (store.from_cards).
        self.grammar_cards = grammar_cards
        self.read_wanikani = read_wanikani  # Japanese's words learned in WaniKani (wanikani.py)
        self.clock = clock
        self.rng = rng or random.Random()
        self.grammar_cache: exposure.Cache = {}
        self.synthesize = synthesize
        self.synthesize_parts = synthesize_parts
        self.audio = audio
        # A line being recorded, so a second request for it (the reader's own and its prefetch,
        # or make_audio's) waits for that recording rather than paying Azure for another.
        self._recording: Once[Path | None] = Once()
        self.voices = voices or DEFAULT_VOICES
        # Which study day it is (study_day.py): the collection's "Next day starts at" as last read,
        # in `zone`, the process's own (TZ) when None.
        self.rollover = rollover
        self.zone = zone
        self.write_meanings = write_meanings
        # When Claude last failed to write word meanings, by language, so a pass that keeps failing
        # doesn't keep asking.
        self._meanings_failed: dict[Code, datetime] = {}
        self._meanings_lock = asyncio.Lock()
        self.write_questions = write_questions
        self.check_questions = check_questions
        self.edit_questions = edit_questions  # question_editor.py
        self.write_asks = (
            write_asks  # what a character asks after a unit's text (character_asks.py)
        )
        # Plans a story's season before its first episode (season_plan.py); without it the episode
        # plans the season itself. A plan made for an episode that was then dropped is kept here by
        # (story, episode), so writing it again doesn't pay for another.
        self.write_plan = write_plan
        self._season_plans: dict[tuple[int, int], str] = {}
        self.edit_text = edit_text  # an editor's pass over each finished text (editor.py)
        self.write_forms = write_forms
        # IPA Claude wrote for words Wiktionary's tables have none for (ai_ipa.py): the pass's
        # lock and last failure, as for meanings, and what's kept, read once per language and added
        # to as it's written.
        self.write_ipa = write_ipa
        self._ipa_failed: dict[Code, datetime] = {}
        self._ipa_lock = asyncio.Lock()
        self._ai_ipa: dict[Code, dict[str, str]] = {}
        # When Claude last failed to pick word forms, by language, as for meanings.
        self._forms_failed: dict[Code, datetime] = {}
        self._forms_lock = asyncio.Lock()
        # All by topic and language: a topic can be writing in one language and failed in another.
        self._topic_locks: dict[tuple[int, Code], asyncio.Lock] = {}
        self._topping_up = asyncio.Lock()
        # Set by a top_up that arrived mid-pass, so the pass runs again (top_up).
        self._top_up_again = False
        # Per language: which voice change the running re-record belongs to, and its lock.
        self._rerecord_gen: dict[Code, int] = {}
        self._rerecord_locks: dict[Code, asyncio.Lock] = {}
        self._writing: set[_Key] = set()
        self._jobs: dict[_Key, Job] = {}  # what's being written now, for the shelf to show
        self._stages: dict[_Key, TextStage] = {}  # where each of those has got to
        self._failures: dict[_Key, _Failure] = {}
        self._tasks: set[asyncio.Task[None]] = set()
        # Claude's writer of new grammar points, and the languages it's writing one for now.
        self.write_point = write_point
        # Translates a pasted text's lines (own_text.py).
        self.write_translation = write_translation
        # Stories asked once this run for how their lines spell the characters (xray_spellings.py),
        # so an answer with nothing in it isn't paid for again every pass.
        self.write_spellings = write_spellings
        self._spellings_asked: set[int] = set()
        # Retrying pasted texts' parts left without English: one pass at a time, and each text once
        # per start (retry_own_translations).
        self._own_retrying = asyncio.Lock()
        self._own_retried: set[int] = set()
        # Own texts being translated now, so none is sent twice at once.
        self._translating: set[int] = set()
        # Videos and episodes being translated again (`retranslate`).
        # and how many of each one's lines have their new English so far.
        self._retranslating: dict[int, int] = {}
        self._writing_points: set[Code] = set()

    # ==== Lexicon ====

    def language(self) -> Code:
        """The language new texts are written and served in (a setting)."""
        return store.load_settings(self.conn).language

    def snapshot(self, language: Code | None = None) -> tuple[list[Entry], Checker]:
        """A language's entries and its checker (cached by `lexicon_from`)."""
        language = language or self.language()
        entries = store.load_snapshot(self.conn, language)[0]
        common = store.load_settings(self.conn).common_for(language)
        extra = [e.text for e in self.wanikani_entries(language)]
        return entries, lexicon_from(entries, language, common, extra)

    def entries(self, language: Code | None = None) -> list[Entry]:
        return self.snapshot(language)[0]

    def writing_lexicon(
        self, language: Code, keep: Iterable[Entry] = ()
    ) -> tuple[list[Entry], Checker]:
        """The entries and checker a new text is written with: `snapshot`'s, less the words with a
        card due today and not answered today (`stretch.waiting`: on the snapshot's day, or by due
        date on a later one). Seen in a text, its gloss a tap away, before its review, a word's
        review becomes short-term recall and FSRS lengthens an interval the learner didn't earn
        (brief, principle 9). Such a word isn't in the model's list and counts as unknown in any
        form, so a draft that uses it goes back naming it. `keep` is the text's practice words,
        never withheld: the ones picked are never waiting, and those of "Read a text with these
        words" were just reviewed in Franki, whatever a snapshot read before its sync says.
        Reading a text, its glosses and its marks still use `snapshot`'s."""
        entries = self.entries(language)
        days = self.snapshot_days(language)
        kept = {e.text for e in keep}
        held = {
            e.text
            for e in entries
            if e.tier != "unreviewed" and waiting(e, days) and e.text not in kept
        }
        common = store.load_settings(self.conn).common_for(language)
        extra = [e.text for e in self.wanikani_entries(language)]
        writing = [e for e in entries if e.text not in held]
        return writing, lexicon_from(entries, language, common, extra, held)

    def wanikani_entries(self, language: Code) -> list[Entry]:
        """Japanese's words learned in WaniKani, as the model's word list shows them; none for
        another language. They aren't deck words, so they're kept out of `snapshot`'s entries."""
        return as_entries(store.load_wanikani(self.conn)) if language == "ja" else []

    def level(self, language: Code) -> Level | None:
        """Your level from the language's snapshot (level.py), None for a language with no frequency
        list, or before its deck has been read."""
        if store.load_snapshot(self.conn, language)[1] is None:
            return None
        entries, lexicon = self.snapshot(language)
        words = known_words(entries, [e.text for e in self.wanikani_entries(language)])
        return level(language, words, lexicon)

    def note_level(self, language: Code) -> Level | None:
        """Your level, with today's figure kept for its trend (level_store.py) the first time it's
        worked out on a study day: by the page, or by the top-up pass, so the trend fills in on days
        the page isn't opened."""
        day = study_day(self.clock(), self.rollover(), self.zone)
        if level_store.has_day(self.conn, language, day):
            return None
        figure = self.level(language)
        if figure is not None:
            level_store.keep(self.conn, language, day, figure)
        return figure

    async def refresh_lexicon(
        self,
        language: Code | None = None,
        force: bool = False,
        max_age: timedelta = store.SNAPSHOT_MAX_AGE,
    ) -> None:
        language = language or self.language()
        if self.read_deck is not None:
            refreshed = await store.refresh_if_stale(
                self.conn, self.read_deck, self.clock(), language, force, max_age
            )
            if refreshed and self.grammar_cards is not None:
                stages = self.grammar_cards(language)
                if stages is not None:
                    store.save_card_grammar(self.conn, language, stages)
        if language == "ja" and self.read_wanikani is not None:
            await store.refresh_wanikani_if_stale(
                self.conn, self.read_wanikani, self.clock(), force
            )

    # ==== Serving ====

    def topic_state(self, topic: Topic, language: Code | None = None) -> TopicState:
        """`topic` is as listed for this language, so its ready count is this language's."""
        key = (topic.id, language or self.language(), "")
        if topic.ready > 0:
            return "ready"
        if key in self._writing:
            return "writing"
        if self._cooling_down(key):
            return "failed"
        return "idle"

    async def next_text(
        self, topic_id: int, words: Iterable[str] = (), about: str = ""
    ) -> StoredText | None:
        """A ready text in the current language, or None while one is being written in the
        background (started here if nothing is writing). A failed write is raised once as
        NotAvailable; asking again after that is a deliberate retry and starts a new write.

        With `words` (the cards just studied, from the app's "Read a text with these words"), the
        text is one written to practice them, never one from the queue. `about` is what really
        happened, which the text is then written from."""
        language = self.language()
        focus = focus_of(words)
        key = (topic_id, language, focus)
        if store.get_topic(self.conn, topic_id, language) is None:
            raise NotFound(topic_id)
        ready = store.next_ready_text(self.conn, topic_id, language, focus)
        if ready is not None:
            return ready
        if key in self._writing:
            return None
        failure = self._failures.get(key)
        if failure is not None and not failure.reported:
            failure.reported = True
            raise NotAvailable(failure.message)
        self._check_setup(language)
        self._failures.pop(key, None)
        self._start(Job(topic_id, language, focus, about=" ".join(about.split())))
        return None

    def _check_setup(self, language: Code) -> None:
        if self.ask_for is None:
            raise NotAvailable("The server has no Claude API key yet.")
        if not store.load_snapshot(self.conn, language)[0]:
            name = LANGUAGES[language].name
            raise NotAvailable(f"The server has no {name} word list from Anki yet.")

    def _start(self, job: Job) -> None:
        # Before the task runs, so a second request sees it.
        self._writing.add(job.key)
        self._jobs[job.key] = job
        task = asyncio.create_task(self._write(job))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _write(self, job: Job) -> None:
        """Writes one text and records how it went. Never raises: this runs unattended."""
        key, topic_id, language = job.key, job.topic_id, job.language
        self._writing.add(key)
        self._jobs[key] = job
        try:
            if await self.make_text(topic_id, language, job.focus, job) is None:
                self._fail(key, MISSED_FLOOR)
        except NotAvailable as e:
            self._fail(key, str(e))
        except GenerationFailed as e:
            self._fail(key, f"Couldn't write a text: {e}")
        except Exception:
            log.exception("Writing a %s text for topic %d failed", language, topic_id)
            self._fail(key, "Something went wrong writing a text. Try again.")
        finally:
            self._writing.discard(key)
            self._jobs.pop(key, None)
            self._stages.pop(key, None)

    def _stage(self, job: Job, stage: TextStage) -> None:
        # Only a job `_write` is tracking: a text made by a direct call has nobody to tell.
        if job.key in self._jobs:
            self._stages[job.key] = stage

    def stage_of(self, job: Job) -> TextStage | None:
        """Where a text being written has got to; None when it isn't being written."""
        return self._stages.get(job.key)

    def writing_stage(self, topic_id: int, words: Iterable[str] = ()) -> TextStage | None:
        """The same for the text a topic's next request is waiting on."""
        return self._stages.get((topic_id, self.language(), focus_of(words)))

    def _fail(self, key: _Key, message: str) -> None:
        self._failures[key] = _Failure(self.clock(), message)

    def failure(self, topic_id: int, language: Code) -> str | None:
        """Why the last write for a topic failed, while it's cooling down; else None."""
        key = (topic_id, language, "")
        return self._failures[key].message if self._cooling_down(key) else None

    def _cooling_down(self, key: _Key) -> bool:
        failure = self._failures.get(key)
        return failure is not None and self.clock() - failure.at < FAILURE_COOLDOWN

    # ==== Writing ====

    async def make_text(
        self,
        topic_id: int,
        language: Code | None = None,
        focus: str = "",
        job: Job | None = None,
    ) -> StoredText | None:
        """Generates and stores one text, or returns None when every attempt was too far under
        the floor to show. One generation per topic and language at a time; a caller that waited
        on the lock gets the text the one before it just wrote instead of writing another. `job`
        says why it's written and how (the shelf, a story episode)."""
        language = language or self.language()
        job = job or Job(topic_id, language, focus)
        lock = self._topic_locks.setdefault((topic_id, language), asyncio.Lock())
        async with lock:
            ready = store.next_ready_text(self.conn, topic_id, language, focus)
            if ready is not None:
                return ready
            story = store.get_story(self.conn, job.story_id) if job.story_id else None
            # A story's topic and the shelf's own ideas are hidden, so they aren't in the list.
            topic = store.get_topic(self.conn, topic_id, language, include_removed=True)
            if topic is None:
                raise NotFound(topic_id)
            if focus and job.reason != "ear":
                # The words were just studied: read the deck now, so a card first learned today
                # counts as known rather than waiting for tomorrow's snapshot.
                await self.refresh_lexicon(language, force=True)
            self._check_setup(language)
            assert self.ask_for is not None
            self._stage(job, "writing")
            entries = self.entries(language)
            difficulty = store.load_difficulty(self.conn, language)
            context = self._story_context(story) if story else None
            planning = Usage()
            if story and context:
                context, planning = await self._plan_season(story, context, language)
            unit = self._unit_for(job, story, topic.name, language)
            request = self._request(
                (story.about or "an ongoing story")
                if story
                else topic.name.removesuffix(by_ear.EAR_TOPIC),
                entries,
                difficulty,
                language,
                "" if job.reason == "ear" else focus,
                form="story" if story else job.form,
                any_words=job.any_words,
                story=context,
                about=job.about,
                genre=story.genre if story else job.genre,
                unit=unit,
            )
            if job.reason == "ear":
                request = by_ear.eased(request)
            # Words due today and not reviewed yet are left out of the list and counted as unknown,
            # so the text doesn't show them before their review (`writing_lexicon`).
            writing, lexicon = self.writing_lexicon(language, keep=request.stretch)
            known = writing + self.wanikani_entries(language)
            extra = {
                "reason": job.reason,
                "story_id": story.id if story else None,
                "episode": context.episode if context else 0,
                "unit": unit.id if unit else "",
            }
            try:
                result = await generate(
                    self.ask_for(
                        known, language, job.model, **({"effort": STORY_EFFORT} if story else {})
                    ),
                    lexicon,
                    request,
                )
            except GenerationFailed as e:
                e.usage += planning
                if e.usage != Usage():
                    # The first attempt got an answer but nothing usable (a refusal, a cut-off,
                    # invalid JSON): stored as dropped with no text, never served, so what it
                    # cost is still on record. A call that got no answer cost nothing.
                    empty = Generated("", (), {}, Coverage((), ()), 1, False, (), usage=e.usage)
                    store.save_text(
                        self.conn,
                        topic_id,
                        empty,
                        [],
                        difficulty.floor,
                        self.clock(),
                        "dropped",
                        request.form,
                        language,
                        _grammar_record(request),
                        focus,
                        stretch_count=PRACTICE_WORDS[request.form],
                        dropped_for=[f"No usable answer: {e}"],
                        **extra,  # type: ignore[arg-type]
                    )
                raise
            if job.reason == "ear":
                result = by_ear.easy_enough(result)
            # The season's plan was written for this episode, so it counts in what the episode cost.
            result = replace(result, usage=result.usage + planning)
            words = list(result.stretch)
            if not result.passed:
                # Stored as dropped, never served, so its cost is still on record.
                store.save_text(
                    self.conn,
                    topic_id,
                    result,
                    words,
                    difficulty.floor,
                    self.clock(),
                    "dropped",
                    request.form,
                    language,
                    _grammar_record(request),
                    focus,
                    stretch_count=PRACTICE_WORDS[request.form],
                    dropped_for=drop_reasons(result, request),
                    **extra,  # type: ignore[arg-type]
                )
                log.warning(
                    "Dropped a %s %r text at %.1f%% after %d attempts ($%.4f)",
                    language,
                    topic.name,
                    result.coverage.ratio * 100,
                    result.attempts,
                    result.usage.cost_usd(),
                )
                return None
            if not result.floor_met:
                log.info(
                    "Kept a %s %r text under the floor at %.1f%%, the closest of %d attempts",
                    language,
                    topic.name,
                    result.coverage.ratio * 100,
                    result.attempts,
                )
            result = await self._edited(
                result, lexicon, request, by_ear.EAR_LEAST if job.reason == "ear" else MINIMUM
            )
            # Pending until its audio is made, so a text is never served half-spoken.
            text_id = store.save_text(
                self.conn,
                topic_id,
                result,
                list(result.stretch),
                difficulty.floor,
                self.clock(),
                "pending",
                request.form,
                language,
                _grammar_record(request),
                focus,
                stretch_count=PRACTICE_WORDS[request.form],
                **extra,  # type: ignore[arg-type]
            )
            if story and context and context.episode == 1:
                store.name_story(self.conn, story.id, result.series, result.cast)
            if story:
                store.set_story_plan(self.conn, story.id, result.plan)
                store.set_story_speech(self.conn, story.id, result.speech)
                if context:
                    store.add_story_characters(self.conn, story.id, result.xray, context.episode)
                # Before the audio, which reads the voices: a new character is given one now and
                # keeps it in every later episode. A language with no voices gives none.
                if LANGUAGES[language].speaks:
                    store.add_story_voices(
                        self.conn,
                        story.id,
                        cast.assign(
                            result.speakers,
                            story.voices,
                            self.voices_for(language),
                            self.cast_presets(language),
                        ),
                    )
            text = store.get_text(self.conn, text_id)
            assert text is not None
            self._stage(job, "translating")
            await self.fill_meanings([text], language)
            await self.fill_ipa([text], language)
            await self.fill_forms([text])
            await self.fill_questions(text)
            await self.fill_asks(text, unit)
            self._stage(job, "recording")
            await self.make_audio(store.get_text(self.conn, text_id) or text)
            store.mark_ready(self.conn, text_id)
            return text

    def _unit_for(
        self, job: Job, story: Story | None, topic: str, language: Code
    ) -> course_unit.CourseUnit | None:
        """The course unit a text is written with: the one under way for an episode of the language's
        pinned story, the one a check text was asked for, and none for any other. Its words are the
        ones a text may show today."""
        kept = course_unit.load(self.conn, language)
        if story is not None:
            pinned = store.pinned_story(self.conn, language)
            unit = kept if pinned is not None and pinned.id == story.id else None
        elif job.unit:
            words = tuple(job.focus.split("\n"))
            unit = (
                kept
                if kept is not None and kept.id == job.unit
                else course_unit.CourseUnit(job.unit, "", "", topic, words)
            )
        else:
            unit = None
        if unit is None:
            return None
        return course_unit.usable(unit, self.entries(language), self.snapshot_days(language))

    async def _edited(
        self, result: Generated, lexicon: Checker, request: TextRequest, least: float
    ) -> Generated:
        """A finished text after the editor's pass (editor.py), or as it was when there's no editor
        or the pass failed. What the pass cost is kept apart from the text's own, as "editing"."""
        if self.edit_text is None:
            return result
        try:
            edits, used = await self.edit_text(result, request)
        except editor.EditFailed as e:
            log.warning("Couldn't edit a %s text: %s", request.language, e)
            if e.usage != Usage():
                store.save_call_cost(
                    self.conn, "editing", request.language, self.clock(), e.usage.cost_usd()
                )
            return result
        store.save_call_cost(self.conn, "editing", request.language, self.clock(), used.cost_usd())
        after, kept = editor.apply(result, edits, lexicon, request, least)
        log.info(
            "Edited a %s text: %d of %d changes kept, %.1f%% known before and %.1f%% after ($%.4f)%s",
            request.language,
            len(kept),
            len(edits.changes),
            result.coverage.ratio * 100,
            after.coverage.ratio * 100,
            used.cost_usd(),
            "".join(f"; {c.part} {c.n}: {c.problem}" for c in kept),
        )
        return after

    def _request(
        self,
        topic: str,
        entries: list[Entry],
        difficulty: Difficulty,
        language: Code | None = None,
        focus: str = "",
        form: Form | None = None,
        any_words: bool = False,
        story: StoryContext | None = None,
        about: str = "",
        genre: Genre = "any",
        unit: course_unit.CourseUnit | None = None,
    ) -> TextRequest:
        language = language or self.language()
        settings = store.load_settings(self.conn)
        rollover = self.rollover()
        start_of_today = study_day_start(self.clock(), rollover, self.zone)
        practiced = store.practiced_days(self.conn, start_of_today, language, rollover, self.zone)
        today = store.practiced_since(self.conn, start_of_today, language)
        self.rotate_grammar(language)
        chosen = store.load_grammar(self.conn)
        mine = [p.id for p in grammar.points_for(language)]
        practice = tuple(p for p in mine if chosen.get(p) == "practice")
        avoid = tuple(p for p in mine if chosen.get(p) == "avoid")
        review = self.review_points(language)
        unset = exposure.unset_points(chosen, language)
        # Words looked up in earlier texts and still outside the deck come back (met.py).
        met = tuple(
            pick_met(
                (
                    PastReading(study_day(at, rollover, self.zone), lines, looked_up, glosses)
                    for at, lines, looked_up, glosses in store.finished_readings(
                        self.conn, self.clock() - timedelta(days=MET_WINDOW_DAYS), language
                    )
                ),
                self.snapshot(language)[1],
                study_day(self.clock(), rollover, self.zone),
            )
        )

        form = form or settings.form
        count = PRACTICE_WORDS[form]

        def request(stretch: list[Entry], choose: int | None = None) -> TextRequest:
            return TextRequest(
                topic,
                tuple(stretch),
                lines=settings.lines,
                floor=difficulty.floor,
                ceiling=difficulty.ceiling,
                choose=choose,
                form=form,
                language=language,
                common=settings.common_for(language) if LANGUAGES[language].counts_common else 0,
                practice=practice,
                avoid=avoid,
                review=review,
                unset=unset,
                unset_uses=difficulty.unset_uses,
                story=story,
                register=settings.register,
                met=met,
                about=about,
                genre=genre,
                unit=unit,
            )

        if focus:
            # Words just studied: the model uses as many of them as fit the topic, up to the usual
            # count. Only words the deck has studied can be practiced; the rest are left out.
            wanted = set(focus.split("\n"))
            studied = [e for e in entries if e.text in wanted and e.tier != "unreviewed"]
            if not studied:
                name = LANGUAGES[language].name
                raise NotAvailable(
                    f"None of those words are in the {name} word list yet. Sync Franki, then try again."
                )
            self.rng.shuffle(studied)
            picked = studied[:STRETCH_CHOICES]
            return request(picked, min(count, len(picked)))
        days = self.snapshot_days(language)
        leeches = settings.leech_words.get(language, False)
        if unit is not None:
            # The model chooses even with Practice words on "any", so the plot can still hold them.
            offered = course_unit.choices(
                unit, entries, self.rng, practiced, days, today=today, leeches=leeches
            )
            return request(offered, count) if offered else request([])
        if any_words:
            # The shelf's "due" text: only words already reviewed today (stretch.py).
            picked = pick_stretch(entries, count, self.rng, practiced, days, True, today)
            return request(picked)
        if settings.stretch_words == "any":
            return request(
                pick_stretch(
                    entries,
                    count,
                    self.rng,
                    practiced,
                    days,
                    today=today,
                    leeches=leeches,
                )
            )
        choices = pick_stretch(
            entries, STRETCH_CHOICES, self.rng, practiced, days, today=today, leeches=leeches
        )
        return request(choices, count) if choices else request([])

    def snapshot_days(self, language: Code) -> int:
        """How many study days ago the language's snapshot was read (0: today), so what it says is
        due and reviewed is read for the right day (stretch.py)."""
        taken_at = store.load_snapshot(self.conn, language)[1]
        if taken_at is None:
            return 0
        rollover = self.rollover()
        today = study_day(self.clock(), rollover, self.zone)
        return max(0, (today - study_day(taken_at, rollover, self.zone)).days)

    # ==== Word meanings ====

    def deck_meanings(self, language: Code) -> dict[str, str]:
        """The meanings the deck teaches: WaniKani's (Japanese), then the deck's own, which win."""
        entries, _ = self.snapshot(language)
        return {
            **{e.text: e.meaning for e in self.wanikani_entries(language)},
            **{e.text: e.meaning for e in entries},
        }

    def meanings(self, language: Code) -> dict[str, str]:
        """What a word's gloss falls back on after a text's own: the deck's meanings, else the first
        meaning the language kept for the word (meanings.py), for a text with none of its own."""
        return {**store.word_meanings(self.conn, language), **self.deck_meanings(language)}

    async def fill_meanings(self, texts: list[StoredText], language: Code) -> None:
        """Glosses the words in `texts` that have no gloss of the text's own or the deck's, in the
        sense of their line in that text (meanings.py). A failure is logged and waits
        `FAILURE_COOLDOWN`; it never keeps a text from being served."""
        if texts:
            await self._fill_words(
                language,
                lambda lexicon: meanings.missing(
                    # Read again here: a text the pass before this one filled has its meanings now.
                    [t for t in (store.get_text(self.conn, x.id) for x in texts) if t],
                    lexicon,
                    self.deck_meanings(language),
                ),
            )

    async def fill_sentence_meanings(
        self, sentences: list[tuple[str, str]], language: Code
    ) -> None:
        """`fill_meanings` for cards' example sentences, as (sentence, its English), so a word in
        one that the deck doesn't gloss has the meaning of that sentence the next time the card's
        words are asked for."""
        if sentences:
            await self._fill_words(
                language,
                lambda lexicon: meanings.missing_in_sentences(
                    sentences,
                    lexicon,
                    self.deck_meanings(language),
                    store.sentence_meanings(self.conn, language, [s for s, _ in sentences]),
                ),
            )

    async def define_word(self, language: Code, word: str, english: str) -> str | None:
        """The meaning of one word the owner tapped that nothing glosses: the one kept for the
        language or the deck's when there is one, else Claude's, asked now (meanings.py) and kept
        so the next tap is free. None when Claude gives nothing usable; raises `MeaningsFailed`
        when the call fails, and `MeaningsUnavailable` with no key. Unlike a background pass it
        ignores the failure cooldown and an empty kept answer, since the owner asked."""
        key = meanings.key(word)
        found = self.meanings(language).get(key) or self.meanings(language).get(word)
        if found:
            return found
        if self.write_meanings is None:
            raise meanings.MeaningsUnavailable
        async with self._meanings_lock:
            await meanings.fill_words(
                self.conn, self.write_meanings, language, [Wanted(key, english)], self.clock
            )
        return self.meanings(language).get(key) or None

    async def _fill_words(self, language: Code, find: Callable[[Checker], list[Wanted]]) -> None:
        if self.write_meanings is None:
            return
        # One pass at a time, so two passes started together don't pay for the same words.
        async with self._meanings_lock:
            failed = self._meanings_failed.get(language)
            if failed is not None and self.clock() - failed < FAILURE_COOLDOWN:
                return
            _, lexicon = self.snapshot(language)
            try:
                await meanings.fill_words(
                    self.conn,
                    self.write_meanings,
                    language,
                    find(lexicon),
                    self.clock,
                )
            except meanings.MeaningsFailed as e:
                log.warning("Couldn't write %s word meanings: %s", language, e)
                self._meanings_failed[language] = self.clock()

    # ==== IPA written by Claude ====

    def ai_ipa(self, language: Code) -> dict[str, str]:
        """The IPA Claude has written for a language, by lower-case word (ai_ipa.py): what the reader
        shows, labeled as AI's, for words Wiktionary's tables have none for. Read once, then kept
        current as `fill_ipa` writes more."""
        if language not in self._ai_ipa:
            self._ai_ipa[language] = {
                w: ipa for w, ipa in store.word_ipa(self.conn, language).items() if ipa
            }
        return self._ai_ipa[language]

    async def fill_ipa(self, texts: list[StoredText], language: Code) -> None:
        """Has Claude write IPA for the words in `texts` that Wiktionary's tables have none for
        (ai_ipa.py). A failure is logged and waits `FAILURE_COOLDOWN`; it never keeps a text from
        being served."""
        if self.write_ipa is None or not texts or not ai_ipa.has_table(language):
            return
        async with self._ipa_lock:
            failed = self._ipa_failed.get(language)
            if failed is not None and self.clock() - failed < FAILURE_COOLDOWN:
                return
            _, lexicon = self.snapshot(language)
            kept = store.word_ipa(self.conn, language)
            wanted = ai_ipa.missing(
                [t for t in (store.get_text(self.conn, x.id) for x in texts) if t], lexicon, kept
            )
            try:
                written = await ai_ipa.fill(self.conn, self.write_ipa, language, wanted, self.clock)
            except ai_ipa.IpaFailed as e:
                log.warning("Couldn't write %s IPA: %s", language, e)
                self._ipa_failed[language] = self.clock()
                return
            self.ai_ipa(language).update(written)

    async def fill_entry_ipa(
        self, language: Code, entries: list[IpaWanted]
    ) -> Literal["ok", "off", "failed"]:
        """Has Claude write IPA for deck entries (a note's Entry with its example sentence as the
        line) that Wiktionary's tables have none for, as `fill_ipa` does for a text's words: the
        MCP's fill_pronunciation asks. A word already asked about (written, or given nothing usable)
        isn't asked again. Says what happened: "ok", "off" (no Claude key on the server) or
        "failed" (the call failed, or one did within `FAILURE_COOLDOWN`)."""
        if self.write_ipa is None:
            return "off"
        if not entries or not ai_ipa.has_table(language):
            return "ok"
        async with self._ipa_lock:
            failed = self._ipa_failed.get(language)
            if failed is not None and self.clock() - failed < FAILURE_COOLDOWN:
                return "failed"
            kept = store.word_ipa(self.conn, language)
            wanted = {
                ai_ipa.key(w.word): w for w in reversed(entries) if ai_ipa.key(w.word) not in kept
            }
            try:
                written = await ai_ipa.fill(
                    self.conn, self.write_ipa, language, list(wanted.values())[::-1], self.clock
                )
            except ai_ipa.IpaFailed as e:
                log.warning("Couldn't write %s IPA: %s", language, e)
                self._ipa_failed[language] = self.clock()
                return "failed"
            self.ai_ipa(language).update(written)
            return "ok"

    async def fill_questions(self, text: StoredText) -> None:
        """Writes the questions for the check after reading (comprehension.py), has the editor
        correct them (question_editor.py) and the cheaper model answer them to keep only those it
        confirms, and keeps them on the text, with what it all cost. A failed writing is logged and
        leaves the text without them, a failed edit or check keeps the questions as they were; none
        of them keeps a text from being served."""
        if self.write_questions is None or text.questions:
            return
        _, lexicon = self.snapshot(text.language)
        # A unit's text is heard before it's read, so its first lines are asked about too.
        opening = course_unit.OPENING_LINES if text.unit else 0
        try:
            raw, used = await (
                self.write_questions(text.language, text.lines, opening=opening)
                if opening
                else self.write_questions(text.language, text.lines)
            )
        except comprehension.QuestionsFailed as e:
            log.warning("Couldn't write questions for %s text %d: %s", text.language, text.id, e)
            if e.usage != Usage():
                store.save_call_cost(
                    self.conn, "questions", text.language, self.clock(), e.usage.cost_usd()
                )
            return
        kept = comprehension.passed(raw, text.lines, lexicon, text.language)
        if self.edit_questions is not None and kept:
            try:
                edits, editing = await self.edit_questions(text.language, text.lines, kept)
                used += editing
                log.info(
                    "Edited %s text %d's questions ($%.4f)%s",
                    text.language,
                    text.id,
                    editing.cost_usd(),
                    "".join(f"; {'dropped ' if e.drop else ''}{e.n}: {e.problem}" for e in edits),
                )
                kept = question_editor.apply(kept, edits, text.lines, lexicon, text.language)
            except editor.EditFailed as e:
                log.warning("Couldn't edit %s text %d's questions: %s", text.language, text.id, e)
                used += e.usage
        if self.check_questions is not None and kept:
            try:
                answers, checking = await self.check_questions(text.language, text.lines, kept)
                kept, used = comprehension.confirmed(kept, answers), used + checking
            except comprehension.QuestionsFailed as e:
                # Kept as the code passed them, as before the check: better than none.
                log.warning(
                    "Couldn't check questions for %s text %d: %s", text.language, text.id, e
                )
                used += e.usage
        store.save_questions(self.conn, text.id, comprehension.most(kept, opening))
        store.save_call_cost(self.conn, "questions", text.language, self.clock(), used.cost_usd())

    async def fill_asks(self, text: StoredText, unit: course_unit.CourseUnit | None) -> None:
        """Writes what a character asks the learner after a unit's text (character_asks.py) and keeps
        it on the text. A draft the code turns down goes back once with what was wrong. Without one
        the text is still served, and ends as any other does."""
        if self.write_asks is None or unit is None or text.asks is not None:
            return
        story = store.get_story(self.conn, text.story_id) if text.story_id else None
        people = (
            character_asks.story_people(text.lines, story.voices, story.speech)
            if story
            else character_asks.dialogue_people(text.roles, text.genders)
        )
        if not people:
            return
        _, lexicon = self.snapshot(text.language)
        request = character_asks.AsksRequest(text.language, text.lines, people, unit)
        used = Usage()
        try:
            for _ in range(2):
                raw, cost = await self.write_asks(request)
                used += cost
                asks, problems = character_asks.read(raw, request, lexicon)
                if asks is not None:
                    store.save_asks(self.conn, text.id, asks)
                    break
                log.info(
                    "Turned down %s text %d's character questions: %s",
                    text.language,
                    text.id,
                    "; ".join(problems),
                )
                request = replace(request, problems=problems)
        except editor.EditFailed as e:
            log.warning(
                "Couldn't write %s text %d's character questions: %s", text.language, text.id, e
            )
            used += e.usage
        if used != Usage():
            store.save_call_cost(
                self.conn, "character_asks", text.language, self.clock(), used.cost_usd()
            )

    async def fill_forms(self, texts: list[StoredText]) -> None:
        """Has Claude pick the grammatical form of the inflected words in `texts` that haven't been
        asked about (forms.py), one call a text, and keeps them on the text with what each cost. A
        failure is logged and waits `FAILURE_COOLDOWN`; it never keeps a text from being served."""
        if self.write_forms is None:
            return
        # One pass at a time, so two passes started together don't pay for the same text.
        async with self._forms_lock:
            for text in texts:
                language = text.language
                if not form_primers.primers(language):
                    continue
                failed = self._forms_failed.get(language)
                if failed is not None and self.clock() - failed < FAILURE_COOLDOWN:
                    continue
                # Read again under the lock: the pass that just finished may have kept it.
                current = store.get_text(self.conn, text.id)
                if current is None or (
                    current.forms is not None and forms.is_current(language, current.forms)
                ):
                    continue
                _, lexicon = self.snapshot(language)
                rows = forms.candidates(current, lexicon)
                if not rows:
                    store.save_forms(self.conn, text.id, {})
                    continue
                try:
                    raw, used = await self.write_forms(language, rows)
                except forms.FormsFailed as e:
                    log.warning("Couldn't pick forms for %s text %d: %s", language, text.id, e)
                    if e.usage != Usage():
                        store.save_call_cost(
                            self.conn, "forms", language, self.clock(), e.usage.cost_usd()
                        )
                    self._forms_failed[language] = self.clock()
                    continue
                store.save_forms(
                    self.conn, text.id, forms.keep(language, raw, rows, self._lemmas(lexicon))
                )
                store.save_call_cost(self.conn, "forms", language, self.clock(), used.cost_usd())

    async def fill_sentence_forms(self, sentences: list[tuple[str, str]], language: Code) -> None:
        """`fill_forms` for cards' example sentences, as (sentence, its English): a sentence not
        asked about yet has its words' forms the next time the card's words are asked for."""
        if self.write_forms is None or not form_primers.primers(language):
            return
        async with self._forms_lock:
            failed = self._forms_failed.get(language)
            if failed is not None and self.clock() - failed < FAILURE_COOLDOWN:
                return
            kept = store.sentence_forms(self.conn, language, [s for s, _ in sentences])
            new = {s: english for s, english in sentences if s not in kept}
            if not new:
                return
            _, lexicon = self.snapshot(language)
            for rows, asked in forms.sentence_batches(list(new.items()), lexicon):
                picked: dict[str, forms.Picked] = {}
                if rows:
                    try:
                        raw, used = await self.write_forms(language, rows)
                    except forms.FormsFailed as e:
                        log.warning("Couldn't pick forms for %s sentences: %s", language, e)
                        if e.usage != Usage():
                            store.save_call_cost(
                                self.conn, "forms", language, self.clock(), e.usage.cost_usd()
                            )
                        self._forms_failed[language] = self.clock()
                        return
                    picked = forms.keep(language, raw, rows, self._lemmas(lexicon))
                    store.save_call_cost(
                        self.conn, "forms", language, self.clock(), used.cost_usd()
                    )
                of = {forms.key(word): sentence for word, _, sentence, _ in rows}
                store.save_sentence_forms(
                    self.conn,
                    language,
                    {s: {w: p for w, p in picked.items() if of[w] == s} for s in asked},
                )

    @staticmethod
    def _lemmas(lexicon: Checker) -> Callable[[str], str | None]:
        """A word's dictionary form in `lexicon`, for the verbs that take a case (forms.keep)."""

        def lemma(word: str) -> str | None:
            return lemma_for(word, lexicon)

        return lemma

    # ==== Grammar ====

    def grammar_exposure(self, language: Code | None = None) -> dict[str, exposure.Exposure]:
        language = language or self.language()
        return exposure.exposure(
            self.conn, self.snapshot(language)[1], language, self.grammar_cache
        )

    def grammar_progress(self, point_id: str) -> rotation.Progress:
        """How far a practiced point has come toward moving on (rotation.py)."""
        rollover = self.rollover()
        since = store.practice_since(self.conn).get(point_id)
        reads = store.practiced_reads(
            self.conn, point_id, datetime.fromisoformat(since) if since else None
        )
        days = {study_day(at, rollover, self.zone) for at in reads}
        answers = store.recent_grammar_answers(self.conn, point_id, rotation.DRILL_WINDOW)
        window = self.clock() - timedelta(days=rotation.JOURNAL_DAYS)
        started = datetime.fromisoformat(since) if since else None
        slips = journal_store.slips(
            self.conn, point_id, max(window, started) if started else window
        )
        return rotation.progress(len(reads), len(days), answers, slips)

    def rotate_grammar(self, language: Code) -> list[store.Rotation]:
        """Moves each of the language's practiced points that has been learned to Know it, and
        starts the easiest point not yet practiced or known in its place (rotation.py). Run before
        a text is written, so the swap applies to it; each one is kept for the shelf's notice. A
        language whose grammar follows its grammar cards is left to them (store.from_cards)."""
        if store.follows_cards(self.conn, language):
            return []
        made: list[store.Rotation] = []
        for point in grammar.points_for(language):
            choices = store.load_grammar(self.conn)
            if choices.get(point.id) != "practice":
                continue
            progress = self.grammar_progress(point.id)
            if not rotation.graduates(progress):
                continue
            nxt = grammar.next_to_learn(language, {**choices, point.id: "normal"})
            changes: dict[str, store.GrammarState | None] = {point.id: "normal"}
            if nxt is not None:
                changes[nxt.id] = "practice"
            now = self.clock()
            store.set_grammar_many(self.conn, changes, now)
            swap = store.Rotation(
                0,
                language,
                point.id,
                nxt.id if nxt else "",
                choices.get(nxt.id, "") if nxt else "",
                now,
                progress.texts,
                progress.days,
                progress.drill_right,
                progress.drill_asked,
                "new",
            )
            made.append(replace(swap, id=store.add_rotation(self.conn, swap)))
            log.info("Grammar rotated: %s learned, %s started", point.id, swap.started or "none")
        if not made:
            self._fill_open_slot(language)
        self._maybe_write_point(language)
        return made

    def _fill_open_slot(self, language: Code) -> None:
        """Starts the next point in the slot a swap left empty because no point was left, once
        there is one (Claude wrote it since): the swap's notice then says what is practiced now."""
        swap = store.open_rotation(self.conn, language)
        if swap is None:
            return
        choices = store.load_grammar(self.conn)
        practiced = [p for p in grammar.points_for(language) if choices.get(p.id) == "practice"]
        nxt = grammar.next_to_learn(language, choices)
        if nxt is None or len(practiced) >= grammar.MAX_PRACTICE:
            return
        store.set_grammar_many(self.conn, {nxt.id: "practice"}, self.clock())
        store.fill_rotation(self.conn, swap.id, nxt.id, choices.get(nxt.id, ""))
        log.info("Grammar rotated: %s started in the slot %s left", nxt.id, swap.graduated)

    def _maybe_write_point(self, language: Code) -> None:
        """Has Claude write the language's next grammar point in the background when it's short of
        points to learn (written_points.py), at most `PER_DAY` a study day, one at a time."""
        write = self.write_point
        if write is None or language in self._writing_points:
            return
        if not written_points.needs_point(language, store.load_grammar(self.conn)):
            return
        start = study_day_start(self.clock(), self.rollover(), self.zone)
        if (
            store.call_count_since(self.conn, "written_points", language, start)
            >= written_points.PER_DAY
        ):
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return  # outside the server's loop (a test, a script): nothing to run it on
        self._writing_points.add(language)

        async def run() -> None:
            try:
                await written_points.write_point(
                    self.conn, self.snapshot, write, language, self.clock()
                )
            finally:
                self._writing_points.discard(language)

        task = loop.create_task(run())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def undo_rotation(self, rotation_id: int) -> str | None:
        """Takes a swap back: the learned point is practiced again (its count starts over) and the
        started one goes back to what it was. A reason when it can't be, because either point has
        been changed since; None when done."""
        swap = store.get_rotation(self.conn, rotation_id)
        if swap is None or swap.state == "undone":
            return "That change has already been undone."
        choices = store.load_grammar(self.conn)
        moved = [
            pid
            for pid, now in ((swap.graduated, "normal"), (swap.started, "practice"))
            if pid and choices.get(pid) != now
        ]
        if moved:
            names = " and ".join(grammar.POINTS[p].name for p in moved if p in grammar.POINTS)
            return f"{names} changed since. Set them on the Grammar screen."
        changes: dict[str, store.GrammarState | None] = {swap.graduated: "practice"}
        if swap.started:
            was = swap.started_was
            changes[swap.started] = (
                "avoid" if was == "avoid" else "normal" if was == "normal" else None
            )
        store.set_grammar_many(self.conn, changes, self.clock())
        store.set_rotation_state(self.conn, rotation_id, "undone")
        return None

    def review_points(self, language: Code | None = None) -> tuple[str, ...]:
        """The known grammar points the next text is asked to work in (exposure.py)."""
        language = language or self.language()
        return exposure.review_points(
            store.load_grammar(self.conn),
            self.grammar_exposure(language),
            store.grammar_offered(self.conn, language),
            language,
        )

    # ==== Audio ====

    def has_audio(self, text_id: int, line: int) -> bool:
        return self.audio is not None and self.audio.has(text_id, line)

    async def make_audio(self, text: StoredText) -> None:
        """Speaks every line that has no audio yet. A failure leaves that line silent and is
        logged; it never keeps the text from being served."""
        for i in range(text.spoken):
            await self.line_audio(text, i)

    def voices_for(self, language: Code) -> dict[str, str]:
        """The language's voice for each slot (languages.VOICE_SLOTS): the one chosen in the app,
        else the default (Thai's man and woman can be set from the environment, config.py; the
        rest are in languages.py), and a second voice there isn't one for is the first."""
        base = {**LANGUAGES[language].voices, **(self.voices if language == "th" else {})}
        return full_voices({**base, **store.load_settings(self.conn).voices.get(language, {})})

    def cast_presets(self, language: Code) -> dict[str, cast.Preset]:
        """The voice and pitch the first character of each kind gets in the language: the ones
        chosen in the app, else what `cast.assign` picks from the language's voices."""
        chosen = store.load_settings(self.conn).cast.get(language, {})
        return cast.presets(self.voices_for(language), chosen)

    async def rerecord(self, language: Code) -> None:
        """Speaks the texts waiting to be read again, after their language's voices changed. A text
        already read keeps its audio until it's opened again with none (`line_audio`)."""
        if self.audio is None:
            return
        # One run per language: a newer voice change supersedes an older run, which stops at its
        # next text, so choosing voices in a row doesn't pile up requests on Azure's rate limit.
        gen = self._rerecord_gen[language] = self._rerecord_gen.get(language, 0) + 1
        async with self._rerecord_locks.setdefault(language, asyncio.Lock()):
            if self._rerecord_gen[language] != gen:
                return
            for text in store.ready_texts(self.conn, language):
                if self._rerecord_gen[language] != gen:
                    return
                if self.silent(text.id):
                    continue
                self.audio.drop(text.id)
                await self.make_audio(text)

    def drop_old_slow_audio(self) -> None:
        """Once: forgets the slow recordings made before `tts.SLOW_RATE` was lowered, so each line is
        recorded again at the new rate the next time it's played slowly (nothing is re-recorded
        unasked, so only lines played cost Azure characters)."""
        if self.audio is None or store.slow_audio_current(self.conn):
            return
        self.audio.drop_slow()
        store.mark_slow_audio_current(self.conn)

    async def time_waiting_texts(self) -> None:
        """Once: re-records the texts waiting to be read whose audio was made before word timings
        (tts.py), so they light up as they're spoken too; a text already read keeps its audio. The
        flag is set when a pass finishes, so one cut short by a restart picks up where it left off
        (a text it re-recorded has its timings and is skipped), and a pass where Azure gave no
        timings (the SDK unusable here) still ends it, rather than re-recording every time."""
        if self.audio is None or self.synthesize is None or store.waiting_texts_timed(self.conn):
            return
        audio = self.audio
        for language in SPEAKING_LANGUAGES:
            async with self._rerecord_locks.setdefault(language, asyncio.Lock()):
                for text in store.ready_texts(self.conn, language):
                    if self.silent(text.id):
                        continue
                    lines = range(text.spoken)
                    if any(
                        audio.has(text.id, i) and not audio.has_marks(text.id, i) for i in lines
                    ):
                        audio.drop(text.id)
                        await self.make_audio(text)
        store.mark_waiting_texts_timed(self.conn)

    async def line_audio(self, text: StoredText, line: int, slow: bool = False) -> Path | None:
        """The cached MP3 for one line (or, past the last, what a character asks after them,
        character_asks.py), made now if it's missing and text to speech is set up. The
        slow recording (`tts.SLOW_RATE`) is its own file, made the first time it's asked for."""
        if self.audio is None or not 0 <= line < text.spoken:
            return None
        if not LANGUAGES[text.language].speaks or self.silent(text.id):
            return None  # a language with no voice is read, not heard
        if self.audio.has(text.id, line, slow):
            return self.audio.path(text.id, line, slow)
        if self.synthesize is None:
            return None
        return await self._recording.run(
            (text.id, line, slow), lambda: self._record_line(text, line, slow)
        )

    async def _record_line(self, text: StoredText, line: int, slow: bool) -> Path | None:
        assert self.audio is not None and self.synthesize is not None
        if line >= len(text.lines):
            spoken, voice, parts = self._ask_parts(text, line - len(text.lines))
        else:
            spoken, _ = parse_line(text.lines[line].text, LANGUAGES[text.language].spaced)
            voice = voice_for(
                text.lines[line].speaker, text.genders, self.voices_for(text.language)
            )
            parts = self._line_parts(text, line, spoken, voice)
        try:
            # The text's language goes too, for a Multilingual voice, which would otherwise guess it.
            locale = LANGUAGES[text.language].locale
            recorded = None
            if self.synthesize_parts is not None and any(
                p.voice != voice or p.pitch for p in parts
            ):
                try:
                    recorded = await (
                        self.synthesize_parts(parts, locale, rate=SLOW_RATE)
                        if slow
                        else self.synthesize_parts(parts, locale)
                    )
                except TtsFailed as e:
                    # Several voices in one request is unchecked against a live key: a line is
                    # read whole by the narrator rather than left silent if Azure refuses it.
                    log.warning(
                        "Text %d line %d: not recorded in several voices (%s); the narrator reads it",
                        text.id,
                        line,
                        e,
                    )
            if recorded is None:
                recorded = await (
                    self.synthesize(spoken, voice, locale, rate=SLOW_RATE)
                    if slow
                    else self.synthesize(spoken, voice, locale)
                )
        except TtsFailed as e:
            log.warning(
                "No %saudio for text %d line %d: %s", "slow " if slow else "", text.id, line, e
            )
            return None
        # Only a recording Azure made is counted (a cached line never gets here), and a failed one
        # isn't billed, so this is what the audio cost. A slow recording is billed again.
        store.add_audio_chars(self.conn, text.id, billed_chars(spoken))
        self.audio.write(text.id, line, recorded, slow)
        return self.audio.path(text.id, line, slow)

    def _ask_parts(self, text: StoredText, index: int) -> tuple[str, str, list[Part]]:
        """What a character asks after a unit's text: the words, the voice they have in it, and the
        line as that voice speaks it, with the pitch their age gives them in a story."""
        assert text.asks is not None
        spoken = text.asks.lines[index].text
        story = store.get_story(self.conn, text.story_id) if text.story_id else None
        given = (
            story.voices.get(cast.find(story.voices, text.asks.speaker) or "") if story else None
        )
        if given is not None:
            return spoken, given.voice, [Part(spoken, given.voice, given.pitch)]
        voice = voice_for(text.asks.speaker, text.genders, self.voices_for(text.language))
        return spoken, voice, [Part(spoken, voice)]

    def _line_parts(self, text: StoredText, line: int, spoken: str, narrator: str) -> list[Part]:
        """A story episode's line as the voices that speak it (cast.py): the narrator's and each
        character's, from the voices the story gave them. A line with no quotation by a character
        the story has a voice for is one part, in the narrator's voice."""
        story = store.get_story(self.conn, text.story_id) if text.story_id else None
        if story is None or not story.voices:
            return [Part(spoken, narrator)]
        return cast.line_parts(spoken, text.lines[line].quotes, story.voices, narrator)

    def count_existing_audio(self) -> None:
        """Once: estimates what the audio recorded before characters were counted cost, as the
        characters of every line that has audio on the volume. It leaves out lines recorded and
        replaced since, so those texts read a little low."""
        if self.audio is None:
            return
        texts = store.texts_missing_audio_chars(self.conn)
        if texts is None:
            return
        for text in texts:
            spaced = LANGUAGES[text.language].spaced
            chars = sum(
                billed_chars(parse_line(ln.text, spaced)[0])
                for i, ln in enumerate(text.lines)
                if self.audio.has(text.id, i)
            )
            if chars:
                store.add_audio_chars(self.conn, text.id, chars)
        store.mark_audio_chars_counted(self.conn)

    # ==== Top-up and readings ====

    async def top_up(self) -> None:
        """Refreshes the current language's lexicon if it's a day old and writes each running
        story's next episode if it has none waiting (so a story left unread writes nothing more). Nothing else is written unasked: the shelf holds only
        texts the owner asked for. Only the current language, so having several doesn't multiply
        the spending. Runs after a response is sent. A call while a pass is running doesn't start a
        second one, but it isn't dropped either: the running pass goes round once more when it
        finishes, because the call usually follows a change the pass may already have gone past
        (an episode just read). The first pass also re-records the texts waiting to be read with
        word timings (`time_waiting_texts`), and each pass translates pasted texts' parts left
        without English (`retry_own_translations`). A missing key or word list stops it quietly."""
        if self._topping_up.locked():
            self._top_up_again = True
            return
        async with self._topping_up:
            self._top_up_again = True
            while self._top_up_again:
                self._top_up_again = False
                await self._top_up_pass()

    async def fill_spellings(self, language: Code) -> None:
        """Once a run for each story with characters kept before the lines' spellings were asked for
        (X-Ray, `xray_spellings.py`): Claude says which name the lines mark is which character, and
        only a name the lines really mark is kept. A language written in Latin letters has nothing
        to add, and a failed call is logged and not repeated until the server restarts."""
        if self.write_spellings is None:
            return
        spaced = LANGUAGES[language].spaced
        for story in store.stories(self.conn, language):
            bare = [c for c in story.characters if c["facts"] and not c.get("spellings")]
            if not bare or story.id in self._spellings_asked:
                continue
            self._spellings_asked.add(story.id)
            told = store.episodes(self.conn, story.id)
            marks: dict[str, xray_spellings.Mark] = {}
            for t in told:
                for ln in t.lines:
                    for name in line_names(ln.text, spaced):
                        if name not in marks and not name.isascii():
                            marks[name] = xray_spellings.Mark(
                                name, parse_line(ln.text, spaced)[0], ln.english
                            )
            if not marks:
                continue
            request = xray_spellings.SpellingsRequest(
                language,
                tuple((c["name"], c["facts"][-1]["text"]) for c in bare),
                tuple(marks.values()),
            )
            try:
                found, used = await self.write_spellings(request)
            except xray_spellings.SpellingsFailed as e:
                log.warning("Couldn't match story %s's character names: %s", story.id, e)
                if e.usage is not None:
                    store.save_call_cost(
                        self.conn, "xray_spellings", language, self.clock(), e.usage.cost_usd()
                    )
                continue
            store.save_call_cost(
                self.conn, "xray_spellings", language, self.clock(), used.cost_usd()
            )
            store.add_story_spellings(self.conn, story.id, found)

    async def _top_up_pass(self) -> None:
        self.drop_old_slow_audio()
        await self.time_waiting_texts()
        language = self.language()
        await self.refresh_lexicon(language)
        self.note_level(language)
        # Texts written before their common words were glossed, newest first, a batch a pass.
        recent = store.recent_texts(self.conn, language, BACKFILL_TEXTS)
        await self.fill_meanings(recent, language)
        await self.fill_ipa(recent, language)
        # Texts written before word forms were picked, or before their prepositions were, newest
        # first, a few a pass.
        stale = [t for t in recent if t.forms is None or not forms.is_current(language, t.forms)]
        await self.fill_forms(stale[:BACKFILL_FORMS])
        await self.retry_own_translations()
        await self.fill_spellings(language)
        try:
            self._check_setup(language)
        except NotAvailable as e:
            log.info("Not topping up: %s", e)
            return
        for episode in self._missing_episodes(language):
            if self._idle(episode):
                await self._write(episode)

    def start_missing_episodes(self) -> None:
        """Starts writing each running story's missing next episode now, without waiting for it,
        so the shelf that asked says "Writing episode N" instead of nothing. `top_up` does the
        same after a response; this is the part that has to be in the response."""
        language = self.language()
        try:
            self._check_setup(language)
        except NotAvailable:
            return
        for episode in self._missing_episodes(language):
            if self._idle(episode):
                self._start(episode)

    def _missing_episodes(self, language: Code) -> list[Job]:
        """The jobs for the running stories with no episode waiting."""
        return [
            Job(story.topic_id, language, reason="story", story_id=story.id)
            for story in store.stories(self.conn, language, running_only=True)
            if not self._episode_waiting(story)
        ]

    def _idle(self, job: Job) -> bool:
        return job.key not in self._writing and not self._cooling_down(job.key)

    def _episode_waiting(self, story: Story) -> bool:
        return store.waiting_episode(self.conn, story.id, pending=True) is not None

    def writing(self, language: Code) -> list[Job]:
        """The shelf texts and story episodes being written in a language now."""
        return [j for j in self._jobs.values() if j.language == language and not j.focus]

    # ==== Asked for ====

    def write_about(
        self, name: str, form: Form, model: TextModel = MODEL, genre: Genre = "any"
    ) -> Topic:
        """Starts writing a text on a topic typed in (it joins the shelf when it's ready).
        Raises ValueError for an empty name, NotAvailable when nothing can be
        written yet."""
        language = self.language()
        self._check_setup(language)
        topic = store.add_topic(self.conn, name, self.clock())
        job = Job(topic.id, language, reason="asked", form=form, model=model, genre=genre)
        if job.key not in self._writing:
            self._failures.pop(job.key, None)
            self._start(job)
        return topic

    # ==== Unit checks ====

    def unit_check(
        self, language: Code, scene: str, words: Iterable[str], form: Form, unit: str = ""
    ) -> StoredText | None:
        """A course unit's check text (the app's src/tools/unitCheck.ts): a dialogue to listen to or
        a story to read, on the unit's `scene` and practicing its `words`, with the questions every
        text gets (comprehension.py). As `next_text`: a ready one, or None while it's written in
        the background (started here), and a failed write raised once as NotAvailable. It's
        written in `language` whichever language the reader is on, and kept off the shelf (a
        focus text, under a hidden topic). With `unit` (the app's id for it) it's written as the unit's
        own text, for a language with no story (course_unit.py). Raises ValueError for no scene or no
        words."""
        focus = focus_of(words)
        if not focus:
            raise ValueError("A check needs the unit's words")
        topic_id = store.check_topic(self.conn, scene, self.clock())
        key = (topic_id, language, focus)
        ready = store.next_ready_text(self.conn, topic_id, language, focus)
        if ready is None and unit:
            ready = store.waiting_unit_text(self.conn, language, unit)
        if ready is not None:
            return ready
        if key in self._writing:
            return None
        failure = self._failures.get(key)
        if failure is not None and not failure.reported:
            failure.reported = True
            raise NotAvailable(failure.message)
        self._check_setup(language)
        self._failures.pop(key, None)
        self._start(Job(topic_id, language, focus, reason="check", form=form, unit=unit))
        return None

    def check_stage(self, language: Code, scene: str, words: Iterable[str]) -> TextStage | None:
        """Where a check text being written has got to."""
        row = self.conn.execute(
            "SELECT id FROM topics WHERE name = ?", (" ".join(scene.split()),)
        ).fetchone()
        return self._stages.get((row[0], language, focus_of(words))) if row else None

    # ==== The easy text to listen to ====

    def ear_text(self, language: Code) -> StoredText | None:
        """The easy text waiting to be heard in a language (by_ear.py), or None, with one being written
        in the background (started here) when one can be: the language has voices, and enough of its
        words are known. Quiet about why there is none, since it's offered, never asked for: the plan
        picks something else that day. One that missed is left a day before the next is tried."""
        waiting = by_ear.waiting_id(self.conn, language)
        if waiting is not None:
            return store.get_text(self.conn, waiting)
        if self.audio is None or not LANGUAGES[language].speaks:
            return None
        if any(key[1:] == (language, by_ear.EAR_FOCUS) for key in self._writing):
            return None
        try:
            self._check_setup(language)
        except NotAvailable:
            return None
        entries, lexicon = self.snapshot(language)
        common = store.load_settings(self.conn).common_for(language)
        if not by_ear.enough_words(entries, common) or by_ear.missed_lately(
            self.conn, language, self.clock()
        ):
            return None
        used = by_ear.used_topics(self.conn, language)
        name = by_ear.topic_name(lexicon, used, language, self.rng) + by_ear.EAR_TOPIC
        topic_id = store.check_topic(self.conn, name, self.clock())
        job = Job(topic_id, language, by_ear.EAR_FOCUS, reason="ear", form="dialogue")
        if self._idle(job):
            self._start(job)
        return None

    # ==== Your own texts ====

    def own_preview(self, language: Code, text: str, title: str = "") -> own_text.Preview:
        """What adding a pasted text would give, against the deck as it is now (own_text.preview).
        Raises `own_text.OwnTextRefused` for one that can't be added, and NotAvailable while the
        server has no word list for the language."""
        if not store.load_snapshot(self.conn, language)[0]:
            name = LANGUAGES[language].name
            raise NotAvailable(f"The server has no {name} word list from Anki yet.")
        return own_text.preview(text, title, language, self.snapshot(language)[1])

    def add_own_text(self, language: Code, text: str, title: str = "") -> list[int]:
        """Adds a pasted text as one text per part (own_text.split_parts), each pending until its
        lines are translated and recorded in the background, then on the shelf's own row. Returns
        the texts' ids. Raises as `own_preview` does, and NotAvailable with no Claude key."""
        preview = self.own_preview(language, text, title)
        return self._add_own(language, own_text.checked(text, language), preview.title)

    def _add_own(
        self,
        language: Code,
        lines: list[own_text.OwnLine],
        title: str,
        keep: Callable[[list[int]], None] | None = None,
    ) -> list[int]:
        """`add_own_text` for lines already split: a pasted text's, or a book's chapter's, whose
        `keep` records the texts against the book before they're made (it decides recording)."""
        if self.write_translation is None:
            raise NotAvailable("The server has no Claude API key yet.")
        lexicon = self.snapshot(language)[1]
        parts = own_text.split_parts(lines)
        topic_id = store.add_own_topic(self.conn, title, self.clock())
        ids: list[int] = []
        for n, part in enumerate(parts, 1):
            part_lines = tuple(Line("N", ln.text, "", paragraph=ln.paragraph) for ln in part)
            generated = Generated(
                own_text.part_title(title, n, len(parts)),
                part_lines,
                {},
                check((ln.text for ln in part_lines), lexicon),
                0,
                True,
                (),
            )
            ids.append(
                store.save_text(
                    self.conn,
                    topic_id,
                    generated,
                    [],
                    0.0,
                    self.clock(),
                    "pending",
                    "story",
                    language,
                    reason="own",
                )
            )
        if keep is not None:
            keep(ids)
        job = Job(topic_id, language, reason="own", form="story")
        self._writing.add(job.key)
        self._jobs[job.key] = job
        task = asyncio.create_task(self._make_own(job, ids))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return ids

    def timed_preview(
        self, language: Code, title: str, cues: Sequence[video.Cue], seconds: int
    ) -> own_text.Preview:
        """What adding a timed text (a video's subtitles, a podcast episode's transcript) would
        give, as `own_preview` does for a pasted text, its length the recording's and nothing
        recorded. Raises NotAvailable while the deck can't be read."""
        lines = [own_text.OwnLine(c.text) for c in video.lines_of(cues, language)]
        return own_text.preview_lines(
            lines, title, language, self.snapshot(language)[1], seconds=seconds
        )

    def video_preview(self, language: Code, captions: video.Captions) -> own_text.Preview:
        """`timed_preview` for a video's subtitles. Raises `video.VideoRefused` for one that can't
        be added."""
        captions = video.checked(captions)
        return self.timed_preview(language, captions.title, captions.cues, captions.seconds)

    def add_video(self, language: Code, captions: video.Captions) -> int:
        """Adds a video's subtitles as one text on the own row (video.py). Raises as
        `video_preview` does, and NotAvailable with no Claude key."""
        preview = self.video_preview(language, captions)
        return self._add_timed(
            language,
            preview.title,
            captions.cues,
            lambda text_id, lines: video_store.keep(
                self.conn,
                text_id,
                video_store.VideoText(
                    captions.video_id,
                    captions.channel,
                    captions.generated,
                    tuple((c.start_ms, c.end_ms) for c in lines),
                    captions.title,
                    captions.description,
                    tuple(c.turn for c in lines),
                    captions.published,
                ),
            ),
            "video",
        )

    def add_podcast(
        self,
        language: Code,
        feed: podcast.Feed,
        episode: podcast.Episode,
        cues: Sequence[video.Cue],
    ) -> int:
        """Adds a podcast episode's transcript as one text on the own row (podcast.py). Raises
        NotAvailable with no Claude key, or while the deck can't be read."""
        self.timed_preview(language, episode.title, cues, 0)
        return self._add_timed(
            language,
            episode.title,
            cues,
            lambda text_id, lines: podcast_store.keep(
                self.conn,
                text_id,
                podcast_store.PodcastText(
                    feed.url,
                    episode.guid,
                    feed.title,
                    feed.artwork,
                    episode.audio,
                    tuple((c.start_ms, c.end_ms) for c in lines),
                    episode.description,
                ),
            ),
            "podcast",
        )

    def _add_timed(
        self,
        language: Code,
        title: str,
        cues: Sequence[video.Cue],
        keep: Callable[[int, Sequence[video.Cue]], None],
        watch: Literal["video", "podcast"],
    ) -> int:
        """Adds a timed text as one text on the own row, pending until its lines are translated
        and glossed in the background, with what it plays with kept by `keep` (its id and its
        lines, with their times) before that starts. It isn't recorded: the video or the episode is its sound."""
        if self.write_translation is None:
            raise NotAvailable("The server has no Claude API key yet.")
        lines_of = video.lines_of(cues, language)
        lexicon = self.snapshot(language)[1]
        lines = tuple(Line("N", c.text, "") for c in lines_of)
        generated = Generated(
            title, lines, {}, check((ln.text for ln in lines), lexicon), 0, True, ()
        )
        topic_id = store.add_own_topic(self.conn, title, self.clock())
        text_id = store.save_text(
            self.conn,
            topic_id,
            generated,
            [],
            0.0,
            self.clock(),
            "pending",
            "story",
            language,
            reason="own",
        )
        keep(text_id, lines_of)
        job = Job(topic_id, language, reason="own", form="story", watch=watch)
        self._writing.add(job.key)
        self._jobs[job.key] = job
        task = asyncio.create_task(self._make_own(job, [text_id]))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return text_id

    async def _make_own(self, job: Job, ids: list[int]) -> None:
        """Translates, glosses and records a pasted text's parts in order, so the first can be read
        while the rest are made. Never raises: this runs unattended. Each part is served once its
        turn is over, even one that failed: with no English under its lines (reading it doesn't need
        any, and `retry_own_translations` tries again) or without some audio (made when played)."""
        try:
            for text_id in ids:
                try:
                    await self._make_own_part(text_id, job)
                except Exception:
                    log.exception("Making part %d of a pasted text failed", text_id)
                store.mark_ready(self.conn, text_id)
        except Exception:
            log.exception("Making pasted text %s failed", ids)
        finally:
            self._writing.discard(job.key)
            self._jobs.pop(job.key, None)
            self._stages.pop(job.key, None)

    async def _make_own_part(self, text_id: int, job: Job | None) -> None:
        """Translates one part of a pasted text, adding what that cost to the text's, then glosses
        it and records every line (none in a language with no voice, `line_audio`). A translation
        that fails leaves the part without English. Shared by the first run and the retry."""
        text = store.get_text(self.conn, text_id)
        if text is None:
            return
        if job is not None:
            self._stage(job, "translating")
        await self._translate_own(text)
        text = store.get_text(self.conn, text_id)
        if text is None:
            return
        await self.fill_meanings([text], text.language)
        await self.fill_ipa([text], text.language)
        await self.fill_forms([text])
        # A video's or an episode's text isn't recorded (the video or the episode is its sound), nor
        # a book's chapter opened to read only.
        if self.silent(text_id):
            return
        if job is not None:
            self._stage(job, "recording")
        await self.make_audio(text)

    async def _translate_own(self, text: store.StoredText) -> None:
        """Translates a pasted text's lines, keeping the English (and what it cost) of each run on the
        text as it comes. One cut off by a restart, or that failed, part way is gone on with from the
        first line it didn't reach, so no run is paid for twice; lines past a failure are left as
        they were. Raises only what isn't a failed translation."""
        assert self.write_translation is not None
        self._translating.add(text.id)
        try:
            at = store.start_own_translation(self.conn, text.id)
            lines = [line.text for line in text.lines]
            # The lines before a run with their English, to show the translator.
            english = [line.english for line in text.lines[:at]]
            earlier = own_text.CONTEXT_LINES
            about = self.translation_context(text)
            # A long text (a video's subtitles are one text however long) goes a part's worth at a time.
            for chunk in own_text.chunks(lines[at:]):
                run = about and about.for_run(
                    tuple(about.turns[at : at + len(chunk)]),
                    tuple(
                        zip(lines[max(0, at - earlier) : at], english[max(0, at - earlier) : at])
                    ),
                )
                got, used = await self.write_translation(text.language, chunk, run)
                store.save_own_run(self.conn, text.id, at, got, used.cost_usd())
                english += got
                at += len(chunk)
                if text.id in self._retranslating:
                    self._retranslating[text.id] = at
        except own_text.TranslationFailed as e:
            log.warning("Couldn't translate pasted text %d: %s", text.id, e)
            store.add_own_cost(self.conn, text.id, e.usage.cost_usd())
        finally:
            self._translating.discard(text.id)

    def retranslate(self, text_id: int) -> None:
        """Translates a video's or an episode's lines again, in the background, with what it is
        told now (`translation_context`), for a text made before the translator was given any. The
        English under each line is replaced as its run finishes, and what it costs is added to the
        text's. One that stopped part way is gone on with rather than started over. Raises KeyError for a text that isn't one, NotAvailable with no Claude key, and
        `Retranslating` while it's being translated already."""
        text = store.get_text(self.conn, text_id)
        if text is None or text.reason != "own" or self.translation_context(text) is None:
            raise KeyError(text_id)
        if self.write_translation is None:
            raise NotAvailable("The server has no Claude API key yet.")
        if text_id in self._retranslating or text_id in self._translating:
            raise Retranslating("This text is already being translated again.")
        self._retranslating[text_id] = store.own_done(self.conn, text_id)
        task = asyncio.create_task(self._retranslate(text))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def retranslation(self, text_id: int) -> tuple[int, int] | None:
        """How far a text being translated again has got, as (lines done, lines in all), or None
        when it isn't being."""
        done = self._retranslating.get(text_id)
        text = store.get_text(self.conn, text_id) if done is not None else None
        return None if done is None or text is None else (done, len(text.lines))

    async def _retranslate(self, text: store.StoredText) -> None:
        """Never raises: this runs unattended."""
        try:
            await self._translate_own(text)
        except Exception:
            log.exception("Translating text %d again failed", text.id)
        finally:
            self._retranslating.pop(text.id, None)

    def translation_context(self, text: store.StoredText) -> own_text.Context | None:
        """What a video's or an episode's translation is told about it (own_text.Context), or None
        for a text with no such source. `turns` is for every line, and what's told for each run is
        cut from it. A video from before these were kept has its channel and its text's title."""
        found = video_store.of(self.conn, text.id)
        if found is not None:
            turns = found.turns + (False,) * (len(text.lines) - len(found.turns))
            return own_text.Context(
                "YouTube video", found.title or text.title, found.channel, found.description, turns
            )
        episode = podcast_store.of(self.conn, text.id)
        if episode is not None:
            return own_text.Context(
                "podcast episode", text.title, episode.show, episode.description
            )
        return None

    def silent(self, text_id: int) -> bool:
        """Whether a text is never recorded: a video's or an episode's (its sound is the video's or
        the episode's), or a book's chapter opened to read only (book_store.unrecorded)."""
        return (
            video_store.of(self.conn, text_id) is not None
            or podcast_store.of(self.conn, text_id) is not None
            or book_store.unrecorded(self.conn, text_id)
        )

    def book_chapter_lines(
        self, book_id: int, chapter: int
    ) -> tuple[book_store.Book, str, list[own_text.OwnLine]]:
        """A book's chapter as lines, with the book and the title its texts get. Raises KeyError
        for a book or chapter that isn't there, and NotAvailable while there's no word list."""
        book = book_store.book(self.conn, book_id)
        chapters = book_store.chapters(self.conn, book_id) if book else []
        if book is None or not 0 <= chapter < len(chapters):
            raise KeyError(chapter)
        language = typed(Code, book.language)
        if not store.load_snapshot(self.conn, language)[0]:
            name = LANGUAGES[language].name
            raise NotAvailable(f"The server has no {name} word list from Anki yet.")
        found = chapters[chapter]
        lines = own_text.split_lines(found.text, language)
        return book, own_text.title_of(f"{book.title}: {found.title}", lines), lines

    def add_book_chapter(self, book_id: int, chapter: int, listen: bool) -> list[int]:
        """Makes a book's chapter into texts, one per part as a pasted text's, recorded only when
        `listen`. Raises as `book_chapter_lines` does, and NotAvailable with no Claude key."""
        book, title, lines = self.book_chapter_lines(book_id, chapter)
        return self._add_own(
            typed(Code, book.language),
            lines,
            title,
            keep=lambda ids: book_store.keep_texts(self.conn, book_id, chapter, ids, listen),
        )

    def start_own_retry(self) -> None:
        """Starts `retry_own_translations` without waiting for it, when there's anything to retry:
        run once the server has started, so a part a restart left without English is translated
        before anyone opens it."""
        if self.write_translation is None or not store.untranslated_own_texts(
            self.conn, OWN_TRANSLATION_TRIES
        ):
            return
        task = asyncio.create_task(self.retry_own_translations())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def retry_own_translations(self) -> None:
        """Translates and records, one at a time and as the first run does, the pasted texts' parts
        on the shelf or read whose lines have no English, or only some of it: left so by a restart
        mid-run (the restart makes a pending part ready, `store.connect`), by an error, or by a
        translation that failed. One that stopped part way goes on from there. Each part is tried
        once per start and `OWN_TRANSLATION_TRIES` times since it last got anywhere, so one that
        always fails doesn't cost a call every pass. A part that fails doesn't stop the rest, and a
        call while a pass runs does nothing. Never raises: this runs unattended."""
        if self.write_translation is None or self._own_retrying.locked():
            return
        async with self._own_retrying:
            for text_id in store.untranslated_own_texts(self.conn, OWN_TRANSLATION_TRIES):
                if text_id in self._own_retried:
                    continue
                # Being translated by a tap on Translate again, or done by one, or removed from the
                # shelf, since the list was read: not worth a call.
                if text_id in self._translating or text_id in self._retranslating:
                    continue
                if text_id not in store.untranslated_own_texts(self.conn, OWN_TRANSLATION_TRIES):
                    continue
                self._own_retried.add(text_id)
                try:
                    await self._make_own_part(text_id, None)
                except Exception:
                    log.exception("Translating pasted text %d again failed", text_id)

    def start_story(self, about: str, genre: Genre = "any") -> Story:
        """Starts a new story in the current language, beside any already running, and writes its
        first episode in the background."""
        language = self.language()
        self._check_setup(language)
        story = store.start_story(self.conn, language, about, self.clock(), genre)
        self._start(Job(story.topic_id, language, reason="story", story_id=story.id))
        return story

    async def _plan_season(
        self, story: Story, context: StoryContext, language: Code
    ) -> tuple[StoryContext, Usage]:
        """`context` with the season's plan written for it when it opens a season, and what writing
        the plan cost. A plan that fails is logged and leaves the episode to plan the season, as it
        did before the planner; what it cost still counts."""
        if self.write_plan is None or context.season_episode != 1:
            return context, Usage()
        key = (story.id, context.episode)
        if key in self._season_plans:
            return replace(context, plan=self._season_plans[key], planned=True), Usage()
        try:
            plan, used = await self.write_plan(context, language, story.genre)
        except season_plan.PlanFailed as e:
            log.warning("Couldn't plan season %d of story %d: %s", context.season, story.id, e)
            return context, e.usage
        self._season_plans[key] = plan
        return replace(context, plan=plan, planned=True), used

    def _story_context(self, story: Story) -> StoryContext:
        told = store.episodes(self.conn, story.id)
        chosen = ""
        if told and told[-1].chosen is not None and told[-1].chosen < len(told[-1].choices):
            chosen = told[-1].choices[told[-1].chosen].english
        return StoryContext(
            episode=max((t.episode for t in told), default=0) + 1,
            about=story.about,
            title=story.title,
            cast=story.cast,
            speakers=tuple(cast.Speaker(name, v.gender, v.age) for name, v in story.voices.items()),
            recaps=tuple(t.recap for t in told if t.recap),
            ending=tuple(ln.english for ln in told[-1].lines[-STORY_ENDING_LINES:]) if told else (),
            chosen=chosen,
            plan=story.plan,
            known=tuple(
                f"{c['name']}{_written_in(c)}: {c['facts'][-1]['text']}"
                for c in story.characters
                if c["facts"]
            ),
            taken=self._names_taken(story),
            names=name_spellings(
                ([ln.text for ln in t.lines] for t in told), LANGUAGES[story.language].spaced
            ),
            titles=tuple(dict.fromkeys(t.title for t in told if t.title))[-STORY_RECAPS:],
            endings=tuple(t.lines[-1].english for t in told[-STORY_ENDINGS:] if t.lines),
            speech=tuple(story.speech.items()),
        )

    def _names_taken(self, story: Story) -> tuple[str, ...]:
        """What the language's other stories, running or ended, call their characters: the name
        written in the lines and the cast sentence, which has it in Latin letters as well."""
        taken: list[str] = []
        for other in store.stories(self.conn, story.language):
            if other.id == story.id:
                continue
            names = list(dict.fromkeys([*other.voices, *(c["name"] for c in other.characters)]))
            if names or other.cast:
                taken.append(", ".join(names) + (f" ({other.cast})" if other.cast else ""))
        return tuple(taken)

    def record_reading(self, text_id: int, reading: Reading) -> None:
        """Logs a session and, after a poor or a high check, moves the text's language a level easier
        or harder (difficulty.after_reading). A second reading of a text that's already been read is ignored, so
        a retried request can't log twice or move difficulty twice."""
        status = store.text_status(self.conn, text_id)
        if status is None:
            raise NotFound(text_id)
        if status == "read":
            return
        text = store.get_text(self.conn, text_id)
        if text is not None and text.reason in ("own", "ear"):
            # A pasted text isn't written to the language's level, and one to listen to is written
            # easier than it on purpose, so how it went says nothing about that level: logged as
            # read, and the difficulty left as it is (own_text.py, by_ear.py).
            store.log_reading(self.conn, text_id, reading, self.clock())
            return
        if text is not None:
            reading = replace(
                reading,
                recognition=measure(
                    (line.text for line in text.lines),
                    self.snapshot(text.language)[1],
                    (*reading.words_glossed, *reading.words_flagged),
                ),
            )
        # The check steers on this text's answers and the last text's together (difficulty.py), read
        # before this reading is logged, so one text can't move the next ones by itself. Only a last
        # text written at the level it's at now: a step starts over, so the answers that made it
        # can't make the next one too.
        right, asked = reading.check_right, reading.check_asked
        current = store.load_difficulty(self.conn, text.language) if text is not None else None
        if text is not None and current is not None and asked:
            before = store.previous_check(self.conn, text.language, self.clock() - CHECK_WINDOW)
            if (
                before
                and right is not None
                and nearest_floor(before[2]) == nearest_floor(current.floor)
            ):
                right, asked = right + before[0], asked + before[1]
        store.log_reading(self.conn, text_id, reading, self.clock())
        if text is not None and current is not None:
            after = after_reading(current, right, asked)
            if after != current:
                store.save_difficulty(self.conn, after, text.language)
