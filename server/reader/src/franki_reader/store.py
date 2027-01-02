"""SQLite storage: the lexicon snapshot, topics, generated texts, the reading log, the difficulty
setting and the owner's settings. Only the latest lexicon snapshot is kept (docs/read-and-listen/architecture.md, Lexicon)."""

import hashlib
import json
import logging
import sqlite3
import statistics
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field, replace
from datetime import UTC, date, datetime, timedelta, tzinfo
from itertools import accumulate
from pathlib import Path
from typing import Any, Literal

from franki_reader import auto_store, grammar, xray
from franki_reader.cast import CastVoice, clean_presets, find
from franki_reader.comprehension import Question, from_json
from franki_reader.difficulty import EASIER_FLOOR, STANDARD_FLOOR, Difficulty, nearest_floor
from franki_reader.gateway import AnkiUnavailable
from franki_reader.generator import MODEL, Choice, Form, Generated, Line
from franki_reader.genre import Genre
from franki_reader.ids import next_id, start_counting
from franki_reader.ipa_styles import STYLE as IPA_STYLE
from franki_reader.languages import (
    HIDDEN_LANGUAGES,
    LANGUAGES,
    VOICE_SLOTS,
    Code,
    Gender,
    with_deck,
)
from franki_reader.lexicon import Entry, GrammarCardStage, ReadDeck
from franki_reader.own_text import chunks
from franki_reader.recognition import Recognition
from franki_reader.register import DEFAULT as DEFAULT_REGISTER
from franki_reader.register import Register
from franki_reader.study_day import DEFAULT_ROLLOVER, study_day
from franki_reader.wanikani import ReadWaniKani, WaniKaniUnavailable, WaniKaniWord

SNAPSHOT_MAX_AGE = timedelta(hours=24)
# How the reading log names each language (it said "thai" before there was a second one).
LOG_LANGUAGE: dict[Code, str] = {
    "th": "thai",
    "es": "spanish",
    "de": "german",
    "fr": "french",
    "ru": "russian",
    "el": "greek",
    "pl": "polish",
    "nb": "norwegian",
    "ja": "japanese",
    "en": "english",
    "tok": "toki pona",
}
MODE = "read_listen"

log = logging.getLogger(__name__)

_SCHEMA = """
CREATE TABLE IF NOT EXISTS lexicon (
    note_id INTEGER PRIMARY KEY,
    entry TEXT NOT NULL,
    meaning TEXT NOT NULL,
    tier TEXT NOT NULL,
    due INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wanikani (
    subject_id INTEGER PRIMARY KEY,
    characters TEXT NOT NULL,
    meaning TEXT NOT NULL,
    reading TEXT NOT NULL,
    srs_stage INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    favorite INTEGER NOT NULL DEFAULT 1,  -- no longer read or written; kept so old databases match
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS texts (
    id INTEGER PRIMARY KEY,
    topic_id INTEGER NOT NULL REFERENCES topics(id),
    created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready',
    title TEXT NOT NULL,
    lines TEXT NOT NULL,
    glosses TEXT NOT NULL,
    stretch TEXT NOT NULL,
    coverage REAL NOT NULL,
    token_count INTEGER NOT NULL,
    floor REAL NOT NULL,
    attempts INTEGER NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cache_read_tokens INTEGER NOT NULL,
    cache_write_tokens INTEGER NOT NULL,
    cost_usd REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY,
    text_id INTEGER NOT NULL REFERENCES texts(id),
    logged_at TEXT NOT NULL,
    language TEXT NOT NULL,
    mode TEXT NOT NULL,
    rating TEXT,
    finished INTEGER NOT NULL,
    words_glossed TEXT NOT NULL,
    words_flagged TEXT NOT NULL,
    audio_speed REAL,
    listen_only INTEGER NOT NULL,
    seconds INTEGER NOT NULL
);
-- A finished text heard again, with its words hidden (relisten.py): only counted, so the schedule
-- knows how many of its listens are done. Nothing here is a reading.
CREATE TABLE IF NOT EXISTS listens (
    id INTEGER PRIMARY KEY,
    text_id INTEGER NOT NULL REFERENCES texts(id),
    listened_at TEXT NOT NULL
);
-- Words taken off the marked list, each in its language ('' is every language: a word cleared before
-- 25 December 2026, when a clear had none).
CREATE TABLE IF NOT EXISTS cleared_words (
    word TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT '',
    cleared_at TEXT NOT NULL,
    PRIMARY KEY (word, language)
);
CREATE TABLE IF NOT EXISTS explanations (
    text_id INTEGER NOT NULL REFERENCES texts(id),
    line INTEGER NOT NULL,
    simple INTEGER NOT NULL,
    points TEXT NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (text_id, line, simple)
);
CREATE TABLE IF NOT EXISTS phrase_explanations (
    text_id INTEGER NOT NULL REFERENCES texts(id),
    line INTEGER NOT NULL,
    phrase TEXT NOT NULL,
    simple INTEGER NOT NULL,
    answer TEXT NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (text_id, line, phrase, simple)
);
-- The questions asked about a phrase and Claude's answers, kept briefly so swiping the popup away
-- doesn't lose them (PHRASE_CHAT_TTL). One row per phrase; the whole conversation is replaced on each answer.
CREATE TABLE IF NOT EXISTS phrase_chats (
    text_id INTEGER NOT NULL REFERENCES texts(id),
    line INTEGER NOT NULL,
    phrase TEXT NOT NULL,
    turns TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (text_id, line, phrase)
);
-- Why a word has the form it has (the form quiz's Explain), asked once per word of a line on the owner's tap.
CREATE TABLE IF NOT EXISTS form_explanations (
    text_id INTEGER NOT NULL REFERENCES texts(id),
    line INTEGER NOT NULL,
    word TEXT NOT NULL,
    answer TEXT NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (text_id, line, word)
);
-- Grammar drills' fill-the-gap questions (drills.py): each batch Claude wrote, for its cost, and
-- the questions from it that passed the checks, served oldest-served first. A call that failed after
-- Claude answered is a batch with nothing asked or kept, for its cost (and the day's call count).
CREATE TABLE IF NOT EXISTS drill_batches (
    id INTEGER PRIMARY KEY,
    point_id TEXT NOT NULL,
    language TEXT NOT NULL,
    asked INTEGER NOT NULL,
    kept INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS drill_questions (
    id INTEGER PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES drill_batches(id),
    point_id TEXT NOT NULL,
    before TEXT NOT NULL,
    answer TEXT NOT NULL,
    after TEXT NOT NULL,
    english TEXT NOT NULL,
    wrong TEXT NOT NULL,
    hint TEXT NOT NULL,
    served_at TEXT
);
CREATE INDEX IF NOT EXISTS drill_questions_point ON drill_questions(point_id);
-- A course unit's Listening conversations, or the lines its Replying card asks (unit_cards.py): written
-- once and kept, NULL until a try kept enough. `tries` counts the calls made for it, kept or not, and
-- `tried_at` is the last one's time, so a failed one waits before it's tried again. Costs
-- are in `call_costs` ("unit_cards"), a reply's correction too.
CREATE TABLE IF NOT EXISTS unit_card_sets (
    language TEXT NOT NULL,
    unit TEXT NOT NULL,
    kind TEXT NOT NULL,
    items TEXT,
    tries INTEGER NOT NULL DEFAULT 0,
    tried_at TEXT,
    PRIMARY KEY (language, unit, kind)
);
-- Sentences to say (sentences.py): each batch Claude wrote for a language, for its cost, and the
-- sentences from it that passed the checks, one word each, served least recently served first. A
-- call that failed after Claude answered is a batch with nothing asked or kept, for its cost.
CREATE TABLE IF NOT EXISTS sentence_batches (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    asked INTEGER NOT NULL,
    kept INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sentences (
    id INTEGER PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES sentence_batches(id),
    language TEXT NOT NULL,
    note_id INTEGER NOT NULL,
    word TEXT NOT NULL,
    sentence TEXT NOT NULL,
    english TEXT NOT NULL,
    served_at TEXT
);
CREATE INDEX IF NOT EXISTS sentences_word ON sentences(language, word);
-- The vocabulary check's questions (vocab_check.py): each batch Claude glossed for a language, for its
-- cost, and the words from it that passed the checks. A word is written once and kept. A call that
-- failed after Claude answered is a batch with nothing asked or kept, for its cost.
CREATE TABLE IF NOT EXISTS vocab_batches (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    asked INTEGER NOT NULL,
    kept INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS vocab_items (
    language TEXT NOT NULL,
    lemma TEXT NOT NULL,
    rank INTEGER NOT NULL,
    meaning TEXT NOT NULL,
    wrong TEXT NOT NULL,
    batch_id INTEGER NOT NULL REFERENCES vocab_batches(id),
    PRIMARY KEY (language, lemma)
);
-- Words the owner said "Not interested" to among the suggested words (word_suggestions.py), so
-- they aren't suggested again. Per language; the word as it was suggested.
CREATE TABLE IF NOT EXISTS dismissed_words (
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    dismissed_at TEXT NOT NULL,
    PRIMARY KEY (language, word)
);
-- English words Claude suggested for the deck (rare_words.py), kept after the checks so opening
-- Suggested words doesn't ask again each time. Per language; shown until the deck, the queue or
-- a dismissal has the word.
CREATE TABLE IF NOT EXISTS written_words (
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    meaning TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (language, word)
);
-- The last id given to a row of each table whose rows can be deleted (ids.py), so none is used again.
CREATE TABLE IF NOT EXISTS last_ids (
    name TEXT PRIMARY KEY,
    last INTEGER NOT NULL
);
-- The note queue (note_queue.py): words the owner typed in the app, for Claude to fill in the other
-- fields of in the background. `fields` is what passed the checks (Anki field name -> value), and a
-- row is deleted once the owner saves the note, or removes it, in the app. Nothing here is an Anki note.
CREATE TABLE IF NOT EXISTS note_queue (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    deck TEXT NOT NULL,
    entry TEXT NOT NULL,
    meaning TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'waiting',
    fields TEXT NOT NULL DEFAULT '{}',
    error TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    tried_at TEXT,
    cost_usd REAL NOT NULL DEFAULT 0,
    learner TEXT NOT NULL DEFAULT 'male',
    heard TEXT NOT NULL DEFAULT ''
);
-- English meanings for words in texts that have no gloss from the deck or the text (meanings.py):
-- common words are known without being in the deck, so the model isn't asked to gloss them. Each text
-- asks for its own, in the sense of its line, and keeps them (texts.meanings); a language keeps the
-- first meaning each word was given, as written in lower case, as the fallback for a text or a card's
-- sentence with none of its own. An empty meaning is a word Claude gave none for. A call that failed
-- after Claude answered is a batch with nothing asked or kept, for its cost, and its words are asked
-- again.
CREATE TABLE IF NOT EXISTS meaning_batches (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    asked INTEGER NOT NULL,
    kept INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS word_meanings (
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    meaning TEXT NOT NULL,
    batch_id INTEGER NOT NULL REFERENCES meaning_batches(id),
    PRIMARY KEY (language, word)
);
-- The meaning each word of a card's example sentence has in that sentence (meanings.py), by the
-- sentence as the card shows it. An empty meaning is a word Claude gave nothing usable for.
CREATE TABLE IF NOT EXISTS sentence_meanings (
    language TEXT NOT NULL,
    sentence TEXT NOT NULL,
    word TEXT NOT NULL,
    meaning TEXT NOT NULL,
    PRIMARY KEY (language, sentence, word)
);
-- The grammatical form of each inflected word of a card's example sentence (forms.py), as a text's
-- `forms` is kept, by the sentence as the card shows it. '{}' is a sentence with none to show.
CREATE TABLE IF NOT EXISTS sentence_forms (
    language TEXT NOT NULL,
    sentence TEXT NOT NULL,
    forms TEXT NOT NULL,
    PRIMARY KEY (language, sentence)
);
-- IPA written by Claude for words with none in Wiktionary's tables (ai_ipa.py), kept for the language
-- by lower-case word. An empty ipa is a word Claude gave nothing usable for, so it isn't asked again.
CREATE TABLE IF NOT EXISTS word_ipa (
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    ipa TEXT NOT NULL,
    written_at TEXT NOT NULL,
    PRIMARY KEY (language, word)
);
CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    topic_id INTEGER NOT NULL REFERENCES topics(id),
    about TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    cast_ TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
);
-- What a call cost when nothing else keeps it: an explanation or a phrase's
-- that failed after Claude answered (their caches hold answers only, so the line can be asked
-- again), memory hints (mnemonics.py; the app keeps the hints, in the note), questions for the check
-- after reading (comprehension.py; every call, as the questions are kept on the text), and a card recorded by
-- an Azure voice (POST /api/speech), as the characters Azure billed. A recording's language is
-- left empty: recordings are counted all together, and an older app doesn't say it.
CREATE TABLE IF NOT EXISTS call_costs (
    id INTEGER PRIMARY KEY,
    feature TEXT NOT NULL,
    language TEXT NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0,
    audio_chars INTEGER NOT NULL DEFAULT 0
);

-- Phrases of an audio lesson the learner asked to hear again or answered slowly, for a review
-- (lesson.build_review). `review_id` is the review they went into, NULL until then.
CREATE TABLE IF NOT EXISTS lesson_marks (
    id INTEGER PRIMARY KEY,
    lesson_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    english TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    review_id INTEGER,
    UNIQUE (lesson_id, text)
);

-- Audio lessons (lesson.py): a lesson is asked for by a scene, written and spoken in the
-- background (state "making"), and is then "ready" with its MP3 in the audio folder, or "failed"
-- with the reason. `plan` is what the app shows of it (lesson.describe), as JSON.
CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    scene TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    plan TEXT NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'making',
    error TEXT NOT NULL DEFAULT '',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

-- Your topics (grammar_topics.py): grammar pages the owner asked for by name. `status` is
-- writing, ready or failed; `note` is what to tell the owner about the last write that failed.
-- `title_key` is the casefolded title, so one topic is one title in a language. Not a reading
-- topic (`topics`): those are subjects for texts.
CREATE TABLE IF NOT EXISTS grammar_topics (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    title TEXT NOT NULL,
    title_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'writing',
    note TEXT,
    lead TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    examples TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    UNIQUE (language, title_key)
);
-- Every write Claude was asked for a page, by `topic_id` (kept after the page is deleted, for its
-- cost and the day's count), cost 0 until it finishes.
CREATE TABLE IF NOT EXISTS grammar_topic_writes (
    id INTEGER PRIMARY KEY,
    topic_id INTEGER NOT NULL,
    language TEXT NOT NULL,
    created_at TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0
);

-- Practice questions answered on the phone (src/db's grammar_answers), sent here so the server can
-- tell when a practiced point has been learned (rotation.py). A copy: the phone keeps its own, and
-- the same answer sent twice is kept once.
CREATE TABLE IF NOT EXISTS grammar_answers (
    point_id TEXT NOT NULL,
    drill_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    correct INTEGER NOT NULL,
    answered_at TEXT NOT NULL,
    PRIMARY KEY (point_id, drill_id, answered_at)
);

-- Time spent speaking (week_store.py): a Situations conversation, an audio lesson's turns or a talk,
-- measured on the phone and sent when it ends. `key` is the phone's id for it, so one sent twice
-- (held while offline, then resent) is kept once.
CREATE TABLE IF NOT EXISTS speaking (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    kind TEXT NOT NULL,
    seconds INTEGER NOT NULL,
    at TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE
);

-- Time a video or a podcast episode played (week_store.py), measured on the phone and sent as it
-- stops, and the length of an audio lesson each time it's played to the end (`mark_lesson_heard`, kind
-- `lesson`). Counted as listening, whether or not a transcript was read along with. `key` is the phone's
-- id for it (`lesson:<id>:<time>` for a lesson), so one sent twice is kept once.
CREATE TABLE IF NOT EXISTS heard_media (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    kind TEXT NOT NULL,
    seconds INTEGER NOT NULL,
    at TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE
);

-- What went wrong on the phone (week_store.py), sent for the weekly review: the reason given on
-- Again (`source` card, `reason` a MissReason key, or `sense:2`), and a Forms practice miss (`forms`,
-- `gender` or `endings`). `key` is the phone's id for it, so one sent twice is kept once; `at` is the
-- phone's time, an ISO string.
CREATE TABLE IF NOT EXISTS misses (
    key TEXT PRIMARY KEY,
    language TEXT NOT NULL,
    source TEXT NOT NULL,
    reason TEXT NOT NULL,
    at TEXT NOT NULL
);

-- Native speakers' recordings found on Wikimedia Commons for a word (native_store.py,
-- franki_speech.commons): the recordings as JSON, newest lookup kept, so a word is asked about
-- again only once its answer is old (`native_store.FOUND_DAYS`, `NONE_DAYS`).
CREATE TABLE IF NOT EXISTS native_lookups (
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    recordings TEXT NOT NULL,
    looked_at TEXT NOT NULL,
    PRIMARY KEY (language, word)
);

-- A text made from a video's subtitles (video.py, video_store.py): the YouTube video it plays with,
-- its channel, whether the subtitles were YouTube's automatic ones, and each line's start and end in
-- milliseconds (JSON [[start, end], ...], line for line with the text's). Its whole title, the start
-- of its description and which lines start a new speaker's turn (JSON [false, true, ...]) are what
-- translating it was told; empty before 29 November 2026.
CREATE TABLE IF NOT EXISTS video_texts (
    text_id INTEGER PRIMARY KEY,
    video_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    generated INTEGER NOT NULL,
    times TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    turns TEXT NOT NULL DEFAULT '[]',
    published TEXT NOT NULL DEFAULT ''
);

-- A book (book_store.py): an EPUB's chapters, read on the phone and kept here, each made into a text
-- only when it's opened (`book_texts`). `listen` says whether that chapter's texts are recorded.
CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS book_chapters (
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    title TEXT NOT NULL,
    text TEXT NOT NULL,
    PRIMARY KEY (book_id, chapter)
);
CREATE TABLE IF NOT EXISTS book_texts (
    text_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    listen INTEGER NOT NULL
);

-- A text made from a podcast episode's transcript (podcast.py, podcast_store.py): the show's feed,
-- the episode's guid, its title, artwork and audio, and each line's start and end in milliseconds
-- (JSON [[start, end], ...], line for line with the text's), and the start of its notes, which
-- translating it was told; empty before 29 November 2026.
CREATE TABLE IF NOT EXISTS podcast_texts (
    text_id INTEGER PRIMARY KEY,
    feed TEXT NOT NULL,
    guid TEXT NOT NULL,
    show TEXT NOT NULL,
    artwork TEXT NOT NULL,
    audio TEXT NOT NULL,
    times TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

-- An episode's transcript made by Azure (podcast.py, Transcribe), kept so it's never paid for twice:
-- its cues as JSON [[start, end, text], ...], each word it heard the same way (null when the cues are
-- the words, and for one made before 1 January 2027), and what it cost.
CREATE TABLE IF NOT EXISTS podcast_transcripts (
    feed TEXT NOT NULL,
    guid TEXT NOT NULL,
    cues TEXT NOT NULL,
    words TEXT,
    cost_usd REAL NOT NULL,
    made_at TEXT NOT NULL,
    PRIMARY KEY (feed, guid)
);

-- The podcast shows being followed (podcast_store.py): the feed's address and what the add screen
-- lists it by, and the newest episode with a transcript as of when it was last opened, which the
-- phone counts the new ones from ('' when it had none). `language` is the one the show is listed
-- under on Listen (a show is followed in one language; it can be moved to another).
CREATE TABLE IF NOT EXISTS podcast_follows (
    feed TEXT PRIMARY KEY,
    language TEXT NOT NULL DEFAULT 'th',
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    artwork TEXT NOT NULL,
    seen_guid TEXT NOT NULL DEFAULT '',
    followed_at TEXT NOT NULL
);

-- The YouTube channels and playlists being followed (video_store.py). The server can't reach
-- YouTube, so the phone lists them and says what each is called; `seen` holds the video ids listed
-- when it was last opened (JSON ["id", ...]), and the phone counts as new the ones listed since.
-- `language` is the one its videos' subtitles are read in.
CREATE TABLE IF NOT EXISTS video_follows (
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    language TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    thumbnail TEXT NOT NULL,
    seen TEXT NOT NULL DEFAULT '[]',
    followed_at TEXT NOT NULL,
    PRIMARY KEY (kind, source)
);

-- Videos marked watched and episodes marked played from outside the app (media_store.py, the MCP's
-- mark_videos_watched and mark_episodes_played): a video by its YouTube id (`source` is ''), an
-- episode by its show's feed and its guid. Kept apart from `readings` on purpose: a mark is never a
-- reading, so it adds nothing to the reading log, its minutes or the level, and it works for a video
-- or an episode that was never prepared. The app lists a marked one as Watched or Played.
CREATE TABLE IF NOT EXISTS media_marks (
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    item TEXT NOT NULL,
    marked_at TEXT NOT NULL,
    PRIMARY KEY (kind, source, item)
);

-- Automatic preparing (auto_prepare.py, auto_store.py). `auto_sources`: the followed shows (kind
-- 'podcast', by feed), channels and playlists whose new episodes and videos are prepared without a tap,
-- in `language`. `auto_considered`: each episode (by guid) or video (by id) already decided on, and how
-- ('before' for one there when it was turned on, 'prepared', 'limit', or why it was left), so none is
-- looked at twice. `auto_spent`: what it spent, for the monthly limit: a text's estimate until its own
-- cost is known (`text_id`), and an Azure transcript's cost.
CREATE TABLE IF NOT EXISTS auto_sources (
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    language TEXT NOT NULL,
    since TEXT NOT NULL,
    PRIMARY KEY (kind, source)
);
CREATE TABLE IF NOT EXISTS auto_considered (
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    item TEXT NOT NULL,
    outcome TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (kind, source, item)
);
-- An episode a passing failure stopped (a site down, Azure busy), to be tried again (`auto_store.later`):
-- how many times it has been tried, when last, and why it failed. Gone once it's decided on.
CREATE TABLE IF NOT EXISTS auto_retries (
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    item TEXT NOT NULL,
    tries INTEGER NOT NULL,
    at TEXT NOT NULL,
    reason TEXT NOT NULL,
    PRIMARY KEY (kind, source, item)
);
CREATE TABLE IF NOT EXISTS auto_spent (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    text_id INTEGER,
    estimate_usd REAL NOT NULL DEFAULT 0,
    transcribe_usd REAL NOT NULL DEFAULT 0
);

-- Your level's figure for each study day (level.py, level_store.py), for its trend: how many of
-- the 2,000 most common words are known and the share of everyday speech they make up.
CREATE TABLE IF NOT EXISTS level_days (
    language TEXT NOT NULL,
    day TEXT NOT NULL,
    known_top INTEGER NOT NULL,
    speech REAL,
    PRIMARY KEY (language, day)
);

-- The writing journal (journal.py, journal_store.py): each entry as last written and checked, and
-- the mistakes its first check found, one row each, which the home counts by kind and rotation.py
-- reads for a practiced point. `client_key` is the phone's own id for the entry, so an entry held
-- offline and sent twice is checked once.
CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    client_key TEXT UNIQUE,
    prompt TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL,
    check_json TEXT NOT NULL,
    tries INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    checked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS journal_mistakes (
    entry_id INTEGER NOT NULL REFERENCES journal_entries (id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    grp TEXT NOT NULL,
    kind TEXT NOT NULL,
    was TEXT NOT NULL,
    now TEXT NOT NULL,
    written TEXT NOT NULL,
    corrected TEXT NOT NULL,
    at TEXT NOT NULL,
    -- Why it changed, for the Mistakes page's example.
    note TEXT NOT NULL DEFAULT ''
);
-- The app's copies of its Situations conversations, for the MCP to check (conversation_copies.py), by the
-- phone's own id for each.
CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    language TEXT NOT NULL,
    at TEXT NOT NULL,
    title TEXT NOT NULL,
    copy TEXT NOT NULL
);
-- What Claude drew for the places of role-plays (role_play.py), by the name it gave each thing. One the learner says looks
-- wrong is deleted, and drawn anew the next time a place has it.
CREATE TABLE IF NOT EXISTS place_drawings (
    name TEXT PRIMARY KEY,
    shapes TEXT NOT NULL,
    at TEXT NOT NULL
);
-- Lines corrected in Situations, Sentences and One-minute talk (corrections.py): `source` is which, `grp` what it's
-- counted under, `done_at` when it stopped being brought back (fixed, or made again, and then
-- `replaced_by` is the newer one). `times_right` is on how many days it's been said right since, `due_at`
-- until when it rests, and `put_first` how many conversations in a row it has been owed the first place
-- in. `dismissed_at` is when the learner said it was no mistake, with what that changed in `undo` (JSON).
-- `worth` is whether it's worth practicing (worth.py), NULL until Claude has been asked. `english` is what
-- `corrected` says, which is all that's shown while it's being tried again; empty until it's known.
CREATE TABLE IF NOT EXISTS corrections (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    source TEXT NOT NULL,
    grp TEXT NOT NULL,
    kind TEXT NOT NULL,
    written TEXT NOT NULL,
    corrected TEXT NOT NULL,
    note TEXT NOT NULL,
    at TEXT NOT NULL,
    done_at TEXT,
    times_right INTEGER NOT NULL DEFAULT 0,
    due_at TEXT,
    put_first INTEGER NOT NULL DEFAULT 0,
    replaced_by INTEGER,
    dismissed_at TEXT,
    undo TEXT,
    worth INTEGER,
    english TEXT NOT NULL DEFAULT ''
);

-- Grammar points Claude wrote once a language's catalog was nearly all practiced or known
-- (written_points.py): the point as JSON (name, note, example, explanation, level, word_named, and
-- `spec`, its finder as data). Registered beside the catalog's whenever the store opens.
CREATE TABLE IF NOT EXISTS written_points (
    id TEXT PRIMARY KEY,
    language TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- A grammar point's lesson (grammar_lessons.py): its example lines as JSON
-- ([{line, english, words}]), written once and kept. `status` is writing, ready or failed; `note`
-- is what to tell the owner about a write that failed.
CREATE TABLE IF NOT EXISTS grammar_lessons (
    point_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    examples TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
);

-- Each automatic swap of a practiced point (rotation.py): `graduated` moved to Know it and
-- `started` (empty when there was none left) to Practice from `started_was` ('' for not set).
-- `state` is new until the owner closes the notice (dismissed) or takes it back (undone).
CREATE TABLE IF NOT EXISTS grammar_rotations (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    graduated TEXT NOT NULL,
    started TEXT NOT NULL,
    started_was TEXT NOT NULL,
    at TEXT NOT NULL,
    texts INTEGER NOT NULL,
    days INTEGER NOT NULL,
    drill_right INTEGER NOT NULL,
    drill_asked INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'new'
);
"""


@dataclass(frozen=True)
class Topic:
    id: int
    name: str
    ready: int  # texts waiting to be read


# Why a text is on the shelf (docs/read-and-listen/architecture.md, Shelf): "asked", a topic typed in
# or a Surprise me; "story", an episode of a story. "liked", "due" and "new" are from
# the days the shelf wrote ahead on its own, and are no longer written. "" for texts from before
# the shelf.
# "own": a text the learner pasted in to read (own_text.py), not one written for them.
# "ear": an easy text to listen to first (by_ear.py). "check": from the days a course unit had a check, and
# no longer written. Neither is on the shelf.
Reason = Literal["liked", "due", "new", "asked", "story", "own", "check", "ear", ""]


@dataclass(frozen=True)
class StoredText:
    id: int
    topic_id: int
    title: str
    lines: tuple[Line, ...]
    glosses: dict[str, str]
    stretch: tuple[str, ...]
    coverage: float
    roles: dict[str, str] = field(default_factory=dict)
    # speaker -> "male" or "female" for a dialogue; empty for a story and for a text written
    # before genders were recorded, which is read with A as a man and B as a woman (gender.py).
    genders: dict[str, str] = field(default_factory=dict)
    # speaker -> a characters.CHARACTERS key for a dialogue; empty before characters, which show A and B
    characters: dict[str, str] = field(default_factory=dict)
    form: Form = "dialogue"
    language: Code = "th"
    # {"practice": [point ids], "avoid": [point ids], "review": [point ids]}, as asked for when it
    # was written ("review" since 12 November 2026: known points worked in, exposure.py)
    grammar: dict[str, list[str]] = field(default_factory=dict)
    # Transliterations the model wrote for the words it glossed, by word (the deck's own are
    # read from the lexicon at render time).
    translits: dict[str, str] = field(default_factory=dict)
    reason: Reason = ""
    story_id: int | None = None
    episode: int = 0
    recap: str = ""  # a story episode's one sentence about what happened in it
    # The recap as the shelf shows it: a line in the text's language and its English (empty for an
    # episode written before these, which shows `recap`).
    recap_line: str = ""
    recap_english: str = ""
    # What the reader can pick to happen next, for an episode that ends on a choice, and the
    # index of the one they picked (None until they do, and for good if they never do).
    choices: tuple[Choice, ...] = ()
    chosen: int | None = None
    # Questions about what happens in it, for the check after reading (comprehension.py); none for
    # a text written before them, or whose call failed.
    questions: tuple[Question, ...] = ()
    # The grammatical form of its inflected words, by lower-case word: {"id": a form id (form_primers.py),
    # "preposition", "phrase"} (forms.py), the last two "" for a word with none. Forms kept before the
    # preposition was asked for have only the id. None until the call that picks them has been
    # answered; {} once it was and nothing was a form on the list.
    forms: dict[str, dict[str, str]] | None = None
    # Meanings asked for its words that nothing else glossed, each in its line here (meanings.py), by
    # lower-case word; "" for a word Claude gave none for, so it isn't asked again.
    meanings: dict[str, str] = field(default_factory=dict)
    # Where one of those words means something else in a later line: that line's own meaning of it, by
    # the line's place from 0, then the lower-case word.
    line_meanings: dict[int, dict[str, str]] = field(default_factory=dict)
    # How formal each of those words is where it's used, by lower-case word (meanings.py); a word
    # with none is left out.
    registers: dict[str, str] = field(default_factory=dict)
    # The model that wrote it, as the API reported it ("" for a text a test builds).
    model: str = ""
    # When it was written, naive UTC as stored (None for a text a test builds); the shelf card's date.
    created_at: datetime | None = None
    # The title in English, as the shelf's cover shows it; "" for a text written before it.
    title_english: str = ""

    @property
    def own_glosses(self) -> dict[str, str]:
        """Every gloss the text has of its own: the model's, then the meanings asked for it."""
        return own_glosses(self.glosses, self.meanings)


def own_glosses(glosses: dict[str, str], meanings: dict[str, str]) -> dict[str, str]:
    """A text's glosses (the model's, by the word as it wrote it) with the meanings asked for its
    words (by lower-case word) under them. The reader looks a word up as written, then in lower case."""
    return {**{word: m for word, m in meanings.items() if m}, **glosses}


# "topic": the model chooses stretch words that fit the topic from a list of words reviewed today
# and young words (stretch.py: never one due today and not reviewed yet).
# "any": the stretch words are picked at random from that list and the model has to use them.
StretchWords = Literal["topic", "any"]


# How many lines a dialogue has: short, medium or long.
Length = Literal[6, 8, 12]


@dataclass(frozen=True)
class Settings:
    stretch_words: StretchWords = "topic"
    lines: Length = 8
    form: Form = "dialogue"
    language: Code = "th"  # the language new texts are written and served in
    # The deck each language's word list comes from, where it isn't the default (languages.py).
    decks: dict[str, str] = field(default_factory=dict)
    # The Azure voice for each voice slot (male, male2, female, female2: languages.VOICE_SLOTS) by
    # language, where one was chosen in the app.
    voices: dict[str, dict[str, str]] = field(default_factory=dict)
    # The voice and pitch chosen for each kind of story character (cast.CAST_TYPES) by language:
    # {"ru": {"girl": {"voice": "ru-RU-DariyaNeural", "pitch": 18}}}. A kind with none chosen is
    # given what cast.assign would pick.
    cast: dict[str, dict[str, dict[str, Any]]] = field(default_factory=dict)
    # How many of each language's most common words count as known, where it isn't the default
    # (languages.py). Thai has none: only its deck counts.
    common: dict[str, int] = field(default_factory=dict)
    # How each language is handled by the daily reading tasks other apps show (read_plan.py): "daily",
    # "rotate" or "off", where it isn't the default (rotate).
    daily_tasks: dict[str, str] = field(default_factory=dict)
    # How many rotating languages get a task each study day.
    daily_rotate_count: int = 1
    # How casual or formal the text Claude writes sounds, where a cram or a scene doesn't choose its
    # own (register.py).
    register: Register = DEFAULT_REGISTER
    # The languages whose texts and series may be offered a leech to work in (stretch.py,
    # `pick_stretch`'s `leeches`), where it's on. Off for a language that isn't here.
    leech_words: dict[str, bool] = field(default_factory=dict)
    # The most automatic preparing may spend in a month, in dollars (auto_prepare.py): new episodes and
    # videos of the shows and channels set to prepare them stop once it's reached.
    auto_prepare_usd: float = 10.0

    def common_for(self, language: Code) -> int:
        return self.common.get(language, LANGUAGES[language].common)


@dataclass(frozen=True)
class Reading:
    rating: str | None  # "too_easy", "about_right" or "too_hard"
    finished: bool
    words_glossed: tuple[str, ...]
    words_flagged: tuple[str, ...]
    audio_speed: float | None
    listen_only: bool
    seconds: int
    # The check after reading: questions answered right, of those asked. None when it wasn't taken.
    check_right: int | None = None
    check_asked: int | None = None
    # The meaning quiz on a tapped word (Settings, Quiz me on words I know): the words answered right
    # and wrong. A record only; nothing grades a card from it.
    quiz_right: tuple[str, ...] = ()
    quiz_wrong: tuple[str, ...] = ()
    # How well the known words were recognized in it (recognition.py); None for a reading before it
    # was kept.
    recognition: Recognition | None = None
    # Its questions answered before its words were seen, for a text heard first (by_ear.py): right, of
    # those asked. None when none were.
    ear_right: int | None = None
    ear_asked: int | None = None
    # Of `seconds`, how long was heard with the words hidden, before reading them. A text only
    # listened to (`listen_only`) is all listening whatever this says.
    listened_seconds: int = 0


def connect(path: Path | str) -> sqlite3.Connection:
    # One connection shared by the async handlers, which all run on the event loop's thread.
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    existed = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    conn.executescript(_SCHEMA)
    start_counting(conn, existed)
    if "auto_retries" not in existed:
        auto_store.forget_temporary(conn)
    for language, style in IPA_STYLE.items():
        # What Claude wrote for a language is kept under the style it was asked in (ipa_styles.py):
        # a style that changed since clears what it kept, so those words are asked again. A database
        # with no record is taken to be on the current style, which clears nothing.
        key, digest = f"ipa_style:{language}", hashlib.sha256(style.encode()).hexdigest()
        kept = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
        if kept is not None and kept[0] != digest:
            conn.execute("DELETE FROM word_ipa WHERE language = ?", (language,))
        if kept is None or kept[0] != digest:
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (key, digest))
    listen_columns = {r[1] for r in conn.execute("PRAGMA table_info(listens)")}
    if "key" not in listen_columns:
        # The app's own id for a listen, so one sent twice is counted once; none before it sent one.
        conn.execute("ALTER TABLE listens ADD COLUMN key TEXT")
    if "seconds" not in listen_columns:
        # How long the listen played, for the week's listening time; none before the app sent it.
        conn.execute("ALTER TABLE listens ADD COLUMN seconds INTEGER")
    if "roles" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # Texts written before speakers had roles have none, and show only A and B.
        conn.execute("ALTER TABLE texts ADD COLUMN roles TEXT NOT NULL DEFAULT '{}'")
    for table in ("lexicon", "texts"):
        if "language" not in {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}:
            # Everything from before Spanish is Thai.
            conn.execute(f"ALTER TABLE {table} ADD COLUMN language TEXT NOT NULL DEFAULT 'th'")
    if "genders" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # Who is a man or a woman in a dialogue; none before it was asked, and those texts are
        # read with A as a man and B as a woman.
        conn.execute("ALTER TABLE texts ADD COLUMN genders TEXT NOT NULL DEFAULT '{}'")
    if "characters" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # The drawn character of each speaker; none before they were asked for, and those texts
        # show only A and B.
        conn.execute("ALTER TABLE texts ADD COLUMN characters TEXT NOT NULL DEFAULT '{}'")
    if "grammar" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # The grammar a text was written to practice and avoid; none before grammar choices.
        conn.execute("ALTER TABLE texts ADD COLUMN grammar TEXT NOT NULL DEFAULT '{}'")
    if "form" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # Every text written before stories was a dialogue.
        conn.execute("ALTER TABLE texts ADD COLUMN form TEXT NOT NULL DEFAULT 'dialogue'")
    if "translit" not in {r[1] for r in conn.execute("PRAGMA table_info(lexicon)")}:
        # Transliterations were read from the deck after the first snapshots. The words stay as
        # they are, but with no snapshot time the next refresh reads the deck again to fill them in.
        conn.execute("ALTER TABLE lexicon ADD COLUMN translit TEXT NOT NULL DEFAULT ''")
        conn.execute("DELETE FROM meta WHERE key LIKE 'snapshot_taken_at%'")
    if "translits" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # The model's transliteration of the words it glossed; none before they were asked for.
        conn.execute("ALTER TABLE texts ADD COLUMN translits TEXT NOT NULL DEFAULT '{}'")
    if "focus" not in {r[1] for r in conn.execute("PRAGMA table_info(texts)")}:
        # The words a text was asked to practice (the app's "Read a text with these words"),
        # sorted and joined by newlines; empty for the texts the queue writes on its own.
        conn.execute("ALTER TABLE texts ADD COLUMN focus TEXT NOT NULL DEFAULT ''")
    lexicon_columns = {r[1] for r in conn.execute("PRAGMA table_info(lexicon)")}
    added = False
    for column, sql in (
        # When a note's soonest card comes due, in study days after the snapshot's, and whether one
        # was answered that day, so a word due today and not yet reviewed is never a practice word
        # (stretch.py). `due` then means due and not yet answered.
        ("due_in", "due_in INTEGER"),
        ("reviewed", "reviewed INTEGER NOT NULL DEFAULT 0"),
        # FSRS stability of the note's most fragile studied card (stretch.py's order).
        ("stability", "stability REAL"),
        # The note's Register field, as one of the reader's four or '' (lexicon.normalize_register).
        ("register", "register TEXT NOT NULL DEFAULT ''"),
        # Tagged leech (lexicon.Entry.leech); false until the next snapshot reads the tags.
        ("leech", "leech INTEGER NOT NULL DEFAULT 0"),
    ):
        if column not in lexicon_columns:
            conn.execute(f"ALTER TABLE lexicon ADD COLUMN {sql}")
            added = True
    if added:
        # With no snapshot time, the next refresh reads the deck again to fill them in.
        conn.execute("DELETE FROM meta WHERE key LIKE 'snapshot_taken_at%'")
    if "stage" not in {r[1] for r in conn.execute("PRAGMA table_info(lessons)")}:
        # Where a lesson being made has got to (LessonStage); a lesson already kept is past it.
        conn.execute("ALTER TABLE lessons ADD COLUMN stage TEXT NOT NULL DEFAULT 'writing'")
    if "script" not in {r[1] for r in conn.execute("PRAGMA table_info(lessons)")}:
        # What's said and the learner's turns, with their times (lesson.script_of), as JSON; NULL
        # for a lesson made before it was kept, which has no transcript.
        conn.execute("ALTER TABLE lessons ADD COLUMN script TEXT")
    if "pauses" not in {r[1] for r in conn.execute("PRAGMA table_info(lessons)")}:
        # Where the learner speaks in a lesson's MP3 (lesson_audio.Pause), as JSON; NULL for a lesson
        # made before they were kept, until lesson_service.find_old_pauses has listened for them.
        conn.execute("ALTER TABLE lessons ADD COLUMN pauses TEXT")
    if "heard_at" not in {r[1] for r in conn.execute("PRAGMA table_info(lessons)")}:
        # When the app last said the lesson was played to the end; NULL until it has. A later
        # lesson opens by asking for phrases of the lessons heard (lesson.earlier_phrases).
        conn.execute("ALTER TABLE lessons ADD COLUMN heard_at TEXT")
    if "removed" not in {r[1] for r in conn.execute("PRAGMA table_info(topics)")}:
        # A removed topic is hidden, not deleted, since its texts and readings point at it.
        conn.execute("ALTER TABLE topics ADD COLUMN removed INTEGER NOT NULL DEFAULT 0")
    queue_columns = {r[1] for r in conn.execute("PRAGMA table_info(note_queue)")}
    if "spelling" not in queue_columns:
        # How a word typed the way it sounds is really written, and the other words it could be
        # (JSON), when Claude filled it in (note_queue.Spelled); empty before 21 November 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN spelling TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE note_queue ADD COLUMN alternatives TEXT NOT NULL DEFAULT '[]'")
    if "learner" not in queue_columns:
        # Whose Thai the Context sentence is written as, "male" or "female" (the app's polite
        # ending when the word was queued); "male" before 22 November 2026, and for any other language.
        conn.execute("ALTER TABLE note_queue ADD COLUMN learner TEXT NOT NULL DEFAULT 'male'")
    if "category" not in queue_columns:
        # Which sentence-frame slot the word fits ("place", "thing", "food", "activity", "action"), or
        # "none" when no frame takes it, when Claude said (note_queue.Spelled); empty before 29 November 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN category TEXT NOT NULL DEFAULT ''")
    if "aspect" not in queue_columns:
        # A Russian or Polish verb's aspect, "perfective" or "imperfective", when Claude said (it tags the
        # note, note_queue.aspect_of); empty before 30 November 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN aspect TEXT NOT NULL DEFAULT ''")
    if "english_noun" not in queue_columns:
        # How a noun behaves in English, when Claude said (it tags the note, note_queue.english_noun_of);
        # empty before 22 December 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN english_noun TEXT NOT NULL DEFAULT ''")
    if "heard" not in queue_columns:
        # Where a word added from a text was heard (QueuedHeard, as JSON), empty for a typed one and
        # before 28 November 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN heard TEXT NOT NULL DEFAULT ''")
    if "wanikani" not in queue_columns:
        # A word handed off from WaniKani at Guru (QueuedWaniKani, as JSON), and whether Claude thinks it's
        # worth a card ("word", "kanji" or "no") and why; empty for any other word and before 1 December 2026.
        conn.execute("ALTER TABLE note_queue ADD COLUMN wanikani TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE note_queue ADD COLUMN keep TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE note_queue ADD COLUMN keep_reason TEXT NOT NULL DEFAULT ''")
    if "draft" not in queue_columns:
        # A word whose only refused part was its romanization (JSON, QueuedNote.draft): the note as
        # Claude wrote it, for the owner to use, edit or have asked again; empty for any other word.
        conn.execute("ALTER TABLE note_queue ADD COLUMN draft TEXT NOT NULL DEFAULT ''")
    video_columns = {r[1] for r in conn.execute("PRAGMA table_info(video_texts)")}
    if "title" not in video_columns:
        # What translating a video's subtitles was told (own_text.Context), empty before 29 November 2026.
        conn.execute("ALTER TABLE video_texts ADD COLUMN title TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE video_texts ADD COLUMN description TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE video_texts ADD COLUMN turns TEXT NOT NULL DEFAULT '[]'")
    if "published" not in video_columns:
        # The day the video was published (YYYY-MM-DD, from the phone); empty before 19 December 2026.
        conn.execute("ALTER TABLE video_texts ADD COLUMN published TEXT NOT NULL DEFAULT ''")
    if "language" not in {r[1] for r in conn.execute("PRAGMA table_info(cleared_words)")}:
        # The word alone was the key, so clearing one in French cleared Norwegian's of the same spelling.
        with conn:
            conn.execute("ALTER TABLE cleared_words RENAME TO cleared_words_before")
            conn.execute(
                "CREATE TABLE cleared_words (word TEXT NOT NULL, language TEXT NOT NULL DEFAULT '',"
                " cleared_at TEXT NOT NULL, PRIMARY KEY (word, language))"
            )
            conn.execute(
                "INSERT INTO cleared_words (word, cleared_at)"
                " SELECT word, cleared_at FROM cleared_words_before"
            )
            conn.execute("DROP TABLE cleared_words_before")
    if "listened_seconds" not in {r[1] for r in conn.execute("PRAGMA table_info(readings)")}:
        # A text heard before it was read counted as all reading before 23 December 2026.
        conn.execute("ALTER TABLE readings ADD COLUMN listened_seconds INTEGER NOT NULL DEFAULT 0")
    if "note" not in {r[1] for r in conn.execute("PRAGMA table_info(journal_mistakes)")}:
        # Why the journal's mistake changed; empty before 22 December 2026.
        conn.execute("ALTER TABLE journal_mistakes ADD COLUMN note TEXT NOT NULL DEFAULT ''")
    if "times_right" not in {r[1] for r in conn.execute("PRAGMA table_info(corrections)")}:
        # Before 1 January 2027 saying one right once was enough, and nothing could be marked as no mistake.
        for sql in (
            "times_right INTEGER NOT NULL DEFAULT 0",
            "due_at TEXT",
            "put_first INTEGER NOT NULL DEFAULT 0",
            "replaced_by INTEGER",
            "dismissed_at TEXT",
            "undo TEXT",
        ):
            conn.execute(f"ALTER TABLE corrections ADD COLUMN {sql}")
    if "worth" not in {r[1] for r in conn.execute("PRAGMA table_info(corrections)")}:
        # Before 2 January 2027 every one came back. Those are asked about the first time they're wanted.
        conn.execute("ALTER TABLE corrections ADD COLUMN worth INTEGER")
    if "english" not in {r[1] for r in conn.execute("PRAGMA table_info(corrections)")}:
        # Until 2 January 2027 a corrected line was shown with its note and no translation. Claude gives the older ones theirs.
        conn.execute("ALTER TABLE corrections ADD COLUMN english TEXT NOT NULL DEFAULT ''")
    if "language" not in {r[1] for r in conn.execute("PRAGMA table_info(podcast_follows)")}:
        # Shows followed before they had a language were all Thai, as everything from before Spanish was.
        conn.execute("ALTER TABLE podcast_follows ADD COLUMN language TEXT NOT NULL DEFAULT 'th'")
    if "description" not in {r[1] for r in conn.execute("PRAGMA table_info(podcast_texts)")}:
        conn.execute("ALTER TABLE podcast_texts ADD COLUMN description TEXT NOT NULL DEFAULT ''")
    if "words" not in {r[1] for r in conn.execute("PRAGMA table_info(podcast_transcripts)")}:
        conn.execute("ALTER TABLE podcast_transcripts ADD COLUMN words TEXT")
    if "plan" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # Where a story's season is heading, in a few sentences; empty until an episode gives one.
        conn.execute("ALTER TABLE stories ADD COLUMN plan TEXT NOT NULL DEFAULT ''")
    if "voices" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # The voice each of the story's speaking characters was given, by name (JSON, cast.py),
        # kept for good so a character sounds the same in every episode.
        conn.execute("ALTER TABLE stories ADD COLUMN voices TEXT NOT NULL DEFAULT '{}'")
    if "characters" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # The story's characters and what each episode told about them, as JSON (xray.py).
        conn.execute("ALTER TABLE stories ADD COLUMN characters TEXT NOT NULL DEFAULT '[]'")
    if "genre" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # The kind of story the owner asked for (genre.py), kept for every episode; "any" for a
        # story started before the choice.
        conn.execute("ALTER TABLE stories ADD COLUMN genre TEXT NOT NULL DEFAULT 'any'")
    if "pinned" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # The running story the shelf's card shows, one per language (pin_story). Before several
        # stories could run, the one running was the card's, so it starts pinned.
        conn.execute("ALTER TABLE stories ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0")
        conn.execute(
            "UPDATE stories SET pinned = 1 WHERE active = 1 AND id IN"
            " (SELECT MAX(id) FROM stories WHERE active = 1 GROUP BY language)"
        )
    if "speech" not in {r[1] for r in conn.execute("PRAGMA table_info(stories)")}:
        # How each speaking character talks (what they call themselves and the others, their
        # particles), by name, as JSON: one line each, from the episode that first gave it.
        # Empty for a story until its next episode after 18 December 2026.
        conn.execute("ALTER TABLE stories ADD COLUMN speech TEXT NOT NULL DEFAULT '{}'")
    texts_columns = {r[1] for r in conn.execute("PRAGMA table_info(texts)")}
    for column, sql in (
        # Why a text is on the shelf (Reason); empty for texts written before it.
        ("reason", "reason TEXT NOT NULL DEFAULT ''"),
        # A story episode's story and number, and its one sentence about what happened.
        ("story_id", "story_id INTEGER REFERENCES stories(id)"),
        ("episode", "episode INTEGER NOT NULL DEFAULT 0"),
        ("recap", "recap TEXT NOT NULL DEFAULT ''"),
        # A story episode's choices for what happens next (JSON) and the index the reader picked.
        ("choices", "choices TEXT NOT NULL DEFAULT '[]'"),
        ("chosen", "chosen INTEGER"),
        # Characters Azure has spoken for the text, each time its lines were recorded (a
        # re-recording counts again); what its audio cost is worked out from this.
        ("audio_chars", "audio_chars INTEGER NOT NULL DEFAULT 0"),
        # Questions about the text for the check after reading (JSON, comprehension.py).
        ("questions", "questions TEXT NOT NULL DEFAULT '[]'"),
        # The stretch word count it was written at (generator.PRACTICE_WORDS; the floor column is the
        # target), so a rating steps from it (difficulty.after_reading). NULL before 13 November 2026.
        ("stretch_count", "stretch_count INTEGER"),
        # The form of its inflected words (JSON, forms.py); NULL until Claude has been asked.
        ("forms", "forms TEXT"),
        # A story episode's recap in its own language, written like a line, and that line's English.
        ("recap_line", "recap_line TEXT NOT NULL DEFAULT ''"),
        ("recap_english", "recap_english TEXT NOT NULL DEFAULT ''"),
        # The title in English, shown under it on the shelf's cover; empty for a text written before it.
        ("title_english", "title_english TEXT NOT NULL DEFAULT ''"),
        # Meanings Claude gave for the text's words that nothing else glossed, each asked with the
        # English of its line (meanings.py), by lower-case word; "" for one it gave none for. A
        # text's own, so a word glossed in one sense elsewhere shows the sense it has here.
        ("meanings", "meanings TEXT NOT NULL DEFAULT '{}'"),
        # The lines where one of those words has another sense (JSON, meanings.py): by the line's
        # place from 0, its own meaning of the word. Empty for a text asked before they were kept.
        ("line_meanings", "line_meanings TEXT NOT NULL DEFAULT '{}'"),
        # The register Claude gave those words in their lines (meanings.py), by lower-case word, one
        # of the reader's four; a word it wasn't sure of is left out.
        ("registers", "registers TEXT NOT NULL DEFAULT '{}'"),
        # How many times a pasted text's lines have been sent to be translated (own_text.py) since that
        # last got anywhere, so a part that never translates stops being retried
        # (Engine.retry_own_translations).
        ("own_tries", "own_tries INTEGER NOT NULL DEFAULT 0"),
        # How many lines the translation of an own text under way, or cut off or failed part way, has
        # finished (save_own_run), for the next one to go on from; NULL when none is.
        ("own_done", "own_done INTEGER"),
        # Why a dropped draft was dropped (JSON list of sentences, generator.drop_reasons, or the
        # reason the model's answer was unusable); empty for any other text and for one dropped
        # before 28 November 2026.
        ("dropped_for", "dropped_for TEXT NOT NULL DEFAULT '[]'"),
    ):
        if column not in texts_columns:
            conn.execute(f"ALTER TABLE texts ADD COLUMN {sql}")
    if "own_done" not in texts_columns:
        _find_half_translated(conn)
    readings_columns = {r[1] for r in conn.execute("PRAGMA table_info(readings)")}
    for column in (
        # The check after reading, when it was taken; NULL for readings before it and when it wasn't.
        "check_right",
        "check_asked",
        # The text's words, its known ones and the known ones looked up (recognition.py); NULL for a
        # reading logged before they were kept.
        "tokens",
        "known_tokens",
        "looked_up_tokens",
        "known_types",
        "looked_up_types",
        # The text's questions answered by ear, before its words were seen (by_ear.py); NULL when none were.
        "ear_right",
        "ear_asked",
    ):
        if column not in readings_columns:
            conn.execute(f"ALTER TABLE readings ADD COLUMN {column} INTEGER")
    # The words answered in the meaning quiz, right and wrong (JSON lists); '[]' before they were kept.
    for column in ("quiz_right", "quiz_wrong"):
        if column not in readings_columns:
            conn.execute(f"ALTER TABLE readings ADD COLUMN {column} TEXT NOT NULL DEFAULT '[]'")
    with conn:
        # A text left pending by a restart mid-audio: its missing lines are made on request, and a
        # pasted text's part left without English is translated again (Engine.retry_own_translations).
        conn.execute("UPDATE texts SET status = 'ready' WHERE status = 'pending'")
        _clean_titles(conn)
        _skip_unasked_texts(conn)
        # A lesson heard before its time was kept in heard_media: its last time through, all that's known.
        conn.execute(
            "INSERT INTO heard_media (language, kind, seconds, at, key)"
            " SELECT language, 'lesson', duration_ms / 1000, heard_at, 'lesson:' || id || ':' || heard_at"
            " FROM lessons WHERE heard_at IS NOT NULL AND NOT EXISTS"
            " (SELECT 1 FROM heard_media WHERE kind = 'lesson' AND key LIKE 'lesson:' || lessons.id || ':%')"
        )
    register_written_points(conn)
    return conn


_UNASKED_SKIPPED_KEY = "unasked_texts_skipped"


def _skip_unasked_texts(conn: sqlite3.Connection) -> None:
    """Once: takes the texts written without being asked for (`Reason` "liked", "due", "new" and
    "", from before the shelf held only texts asked for) off the shelf, as Not this would, so the
    Texts row holds only what the owner asks for. The owner chose this on 30 November 2026, when
    about 34 of them had waited unread since the 12th and 13th. Skipped, not deleted: they stay
    in the history and the costs. Episodes, pasted texts and texts asked for are left alone."""
    if _get_meta(conn, _UNASKED_SKIPPED_KEY):
        return
    conn.execute(
        "UPDATE texts SET status = 'skipped' WHERE status = 'ready' AND story_id IS NULL"
        " AND reason IN ('liked', 'due', 'new', '')"
    )
    _set_meta(conn, _UNASKED_SKIPPED_KEY, "1")


def _clean_titles(conn: sqlite3.Connection) -> None:
    """Takes the line markup out of titles kept before the generator did (ทาง|ป่า on the shelf): a
    `|` is a space in a spaced language and nothing in Thai or Japanese, and `*` and `~` go. The
    learner's own texts, videos and episodes keep the title they came with, whatever is in it."""
    unspaced = tuple(code for code, info in LANGUAGES.items() if not info.spaced)
    for table, generated in (("texts", "reason != 'own' AND "), ("stories", "")):
        conn.execute(
            f"UPDATE {table} SET title = TRIM(REPLACE(REPLACE(REPLACE(title, '|',"
            f" CASE WHEN language IN ({', '.join('?' for _ in unspaced)}) THEN '' ELSE ' ' END),"
            " '*', ''), '~', ''))"
            f" WHERE {generated}(INSTR(title, '|') OR INSTR(title, '*') OR INSTR(title, '~'))",
            unspaced,
        )


# ==== Lexicon ====


def _per_language(key: str, language: Code) -> str:
    # Thai keeps the key it had before there was a second language.
    return key if language == "th" else f"{key}:{language}"


def save_snapshot(
    conn: sqlite3.Connection, entries: list[Entry], taken_at: datetime, language: Code = "th"
) -> None:
    """Replaces one language's whole snapshot in one transaction, so a reader never sees half."""
    with conn:
        conn.execute("DELETE FROM lexicon WHERE language = ?", (language,))
        conn.executemany(
            # OR REPLACE: a note moved to the other language's deck belongs to the newer snapshot.
            "INSERT OR REPLACE INTO lexicon"
            " (note_id, entry, meaning, tier, due, language, translit, due_in, reviewed, stability,"
            " register, leech) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    e.note_id,
                    e.text,
                    e.meaning,
                    e.tier,
                    int(e.due),
                    language,
                    e.translit,
                    e.due_in,
                    int(e.reviewed),
                    e.stability,
                    e.register,
                    int(e.leech),
                )
                for e in entries
            ],
        )
        _set_meta(conn, _per_language("snapshot_taken_at", language), taken_at.isoformat())


def load_snapshot(
    conn: sqlite3.Connection, language: Code = "th"
) -> tuple[list[Entry], datetime | None]:
    rows = conn.execute(
        "SELECT note_id, entry, meaning, tier, due, translit, due_in, reviewed, stability, register,"
        " leech FROM lexicon"
        " WHERE language = ? ORDER BY note_id",
        (language,),
    )
    entries = [
        Entry(
            nid,
            entry,
            meaning,
            tier,
            bool(due),
            translit,
            due_in,
            bool(reviewed),
            stability,
            reg,
            bool(leech),
        )
        for nid, entry, meaning, tier, due, translit, due_in, reviewed, stability, reg, leech in rows
    ]
    taken_at = _get_meta(conn, _per_language("snapshot_taken_at", language))
    return entries, datetime.fromisoformat(taken_at) if taken_at else None


def clear_snapshot(conn: sqlite3.Connection, language: Code) -> None:
    """Forgets one language's snapshot, when its deck changes: the old deck's words mustn't be
    written with until the new deck has been read."""
    with conn:
        conn.execute("DELETE FROM lexicon WHERE language = ?", (language,))
        conn.execute(
            "DELETE FROM meta WHERE key = ?", (_per_language("snapshot_taken_at", language),)
        )


def is_stale(
    taken_at: datetime | None, now: datetime, max_age: timedelta = SNAPSHOT_MAX_AGE
) -> bool:
    return taken_at is None or now - taken_at >= max_age


async def refresh_if_stale(
    conn: sqlite3.Connection,
    read: ReadDeck,
    now: datetime,
    language: Code = "th",
    force: bool = False,
    max_age: timedelta = SNAPSHOT_MAX_AGE,
) -> bool:
    """Takes a new snapshot of one language's deck when the last one is `max_age` old (a day unless
    the caller needs a fresher one), or now with `force`. If Anki can't be reached, the old snapshot
    stays in place and the app keeps running on it. Returns whether it refreshed."""
    _, taken_at = load_snapshot(conn, language)
    if not force and not is_stale(taken_at, now, max_age):
        return False
    name = LANGUAGES[language].name
    try:
        entries = await read(with_deck(language, load_settings(conn).decks.get(language)))
    except AnkiUnavailable as e:
        log.warning("%s lexicon not refreshed, using the snapshot from %s: %s", name, taken_at, e)
        return False
    if not entries:
        log.warning("The %s deck has no notes; keeping the snapshot from %s", name, taken_at)
        return False
    save_snapshot(conn, entries, now, language)
    return True


# ==== WaniKani ====
# The vocabulary learned in WaniKani, counted as known Japanese words (wanikani.py). Like the
# lexicon, only the latest list is kept.

_WANIKANI_TAKEN_AT = "wanikani_taken_at"


def save_wanikani(conn: sqlite3.Connection, words: list[WaniKaniWord], taken_at: datetime) -> None:
    with conn:
        conn.execute("DELETE FROM wanikani")
        conn.executemany(
            "INSERT OR REPLACE INTO wanikani (subject_id, characters, meaning, reading, srs_stage)"
            " VALUES (?, ?, ?, ?, ?)",
            [(w.subject_id, w.characters, w.meaning, w.reading, w.srs_stage) for w in words],
        )
        _set_meta(conn, _WANIKANI_TAKEN_AT, taken_at.isoformat())


def load_wanikani(conn: sqlite3.Connection) -> list[WaniKaniWord]:
    rows = conn.execute(
        "SELECT subject_id, characters, meaning, reading, srs_stage FROM wanikani"
        " ORDER BY subject_id"
    )
    return [WaniKaniWord(*row) for row in rows]


async def refresh_wanikani_if_stale(
    conn: sqlite3.Connection, read: ReadWaniKani, now: datetime, force: bool = False
) -> bool:
    """Reads WaniKani again when the last list is a day old, or now with `force`. If it can't be
    read, the last list stays. Returns whether it refreshed."""
    taken_at = _get_meta(conn, _WANIKANI_TAKEN_AT)
    if not force and not is_stale(datetime.fromisoformat(taken_at) if taken_at else None, now):
        return False
    try:
        words = await read()
    except WaniKaniUnavailable as e:
        log.warning("WaniKani not refreshed, using the list from %s: %s", taken_at, e)
        return False
    save_wanikani(conn, words, now)
    return True


# ==== Topics ====


def add_topic(conn: sqlite3.Connection, name: str, now: datetime) -> Topic:
    """Adds a topic, or returns the existing one with that name (ignoring case). A removed topic
    with that name comes back, with any text it still had ready."""
    name = " ".join(name.split())
    if not name:
        raise ValueError("A topic needs a name")
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO topics (name, created_at, removed) VALUES (?, ?, 0)",
            (name, now.isoformat()),
        )
        conn.execute("UPDATE topics SET removed = 0 WHERE name = ? AND removed = 1", (name,))
    row = conn.execute("SELECT id FROM topics WHERE name = ?", (name,)).fetchone()
    topic = get_topic(conn, row[0], include_removed=True)
    assert topic is not None
    return topic


def hidden_topic(conn: sqlite3.Connection, name: str, now: datetime) -> int:
    """The topic an easy text to listen to is filed under (Engine.ear_text). A new one is hidden, so
    it never joins the topic list; a topic already there by that name is used as it is."""
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO topics (name, favorite, created_at, removed) VALUES (?, 0, ?, 1)",
            (name, now.isoformat()),
        )
    row = conn.execute("SELECT id FROM topics WHERE name = ?", (name,)).fetchone()
    return int(row[0])


def get_topic(
    conn: sqlite3.Connection, topic_id: int, language: Code = "th", include_removed: bool = False
) -> Topic | None:
    """A listed topic, or with `include_removed` a removed one too (a story's own topic is)."""
    found = next((t for t in list_topics(conn, language) if t.id == topic_id), None)
    if found is not None or not include_removed:
        return found
    row = conn.execute(
        """SELECT t.id, t.name,
                  (SELECT COUNT(*) FROM texts x WHERE x.topic_id = t.id AND x.status = 'ready'
                   AND x.language = ? AND x.focus = '')
           FROM topics t WHERE t.id = ?""",
        (language, topic_id),
    ).fetchone()
    return Topic(row[0], row[1], row[2]) if row else None


def list_topics(conn: sqlite3.Connection, language: Code = "th") -> list[Topic]:
    """Topics are shared by every language; `ready` counts the texts waiting in this one."""
    rows = conn.execute(
        """SELECT t.id, t.name,
                  (SELECT COUNT(*) FROM texts x WHERE x.topic_id = t.id AND x.status = 'ready'
                   AND x.language = ? AND x.focus = '')
           FROM topics t WHERE t.removed = 0 ORDER BY t.name""",
        (language,),
    )
    return [Topic(i, name, ready) for i, name, ready in rows]


def topic_names(conn: sqlite3.Connection) -> set[str]:
    """Every topic's name, removed ones included."""
    return {name for (name,) in conn.execute("SELECT name FROM topics")}


def remove_topic(conn: sqlite3.Connection, topic_id: int) -> bool:
    """Hides a topic from the list and the background top-up. Returns whether there was one."""
    with conn:
        cur = conn.execute(
            "UPDATE topics SET removed = 1 WHERE id = ? AND removed = 0", (topic_id,)
        )
    return cur.rowcount > 0


# ==== Texts ====


def save_text(
    conn: sqlite3.Connection,
    topic_id: int,
    generated: Generated,
    stretch: list[str],
    floor: float,
    now: datetime,
    status: str = "ready",
    form: Form = "dialogue",
    language: Code = "th",
    grammar: dict[str, list[str]] | None = None,
    focus: str = "",
    reason: Reason = "",
    story_id: int | None = None,
    episode: int = 0,
    stretch_count: int | None = None,
    dropped_for: list[str] | None = None,
) -> int:
    """Stores a generated text. `status` is "pending" while its audio is made, "ready" once it can
    be served, "dropped" for a draft that was never shown (kept only for its cost, with `dropped_for`, why), "read" once
    it's been read, or "skipped" for one taken off the shelf unread (Not this). `floor` and
    `stretch_count` are the difficulty it was written at."""
    u = generated.usage
    with conn:
        cur = conn.execute(
            """INSERT INTO texts (topic_id, created_at, status, title, lines, glosses, stretch,
                   coverage, token_count, floor, attempts, model, input_tokens, output_tokens,
                   cache_read_tokens, cache_write_tokens, cost_usd, roles, form, language, grammar,
                   focus, translits, reason, story_id, episode, recap, genders, characters,
                   choices, stretch_count, recap_line, recap_english, title_english, dropped_for)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                topic_id,
                now.isoformat(),
                status,
                generated.title,
                json.dumps([ln.__dict__ for ln in generated.lines], ensure_ascii=False),
                json.dumps(generated.glosses, ensure_ascii=False),
                json.dumps(stretch, ensure_ascii=False),
                generated.coverage.ratio,
                generated.coverage.counted,
                floor,
                generated.attempts,
                u.model or MODEL,
                u.input_tokens,
                u.output_tokens,
                u.cache_read_tokens,
                u.cache_write_tokens,
                u.cost_usd(),
                json.dumps(generated.roles, ensure_ascii=False),
                form,
                language,
                json.dumps(grammar or {}),
                focus,
                json.dumps(generated.translits, ensure_ascii=False),
                reason,
                story_id,
                episode,
                generated.recap,
                json.dumps(generated.genders),
                json.dumps(generated.characters),
                json.dumps([c.__dict__ for c in generated.choices], ensure_ascii=False),
                stretch_count,
                generated.recap_line,
                generated.recap_english,
                generated.title_english,
                json.dumps(dropped_for or [], ensure_ascii=False),
            ),
        )
    assert cur.lastrowid is not None
    return cur.lastrowid


def set_choice(conn: sqlite3.Connection, text_id: int, index: int) -> str:
    """Records which of an episode's choices the reader picked, replacing an earlier pick. Returns
    "ok", "unknown" for no such text or no such choice on it, or "read" for an episode already
    read, since the next episode is written from the pick once it is."""
    with conn:
        row = conn.execute("SELECT status, choices FROM texts WHERE id = ?", (text_id,)).fetchone()
        if row is None or not 0 <= index < len(json.loads(row[1])):
            return "unknown"
        if row[0] == "read":
            return "read"
        conn.execute("UPDATE texts SET chosen = ? WHERE id = ?", (index, text_id))
    return "ok"


def mark_ready(conn: sqlite3.Connection, text_id: int) -> None:
    with conn:
        conn.execute("UPDATE texts SET status = 'ready' WHERE id = ?", (text_id,))


def text_status(conn: sqlite3.Connection, text_id: int) -> str | None:
    row = conn.execute("SELECT status FROM texts WHERE id = ?", (text_id,)).fetchone()
    return row[0] if row else None


def next_ready_text(
    conn: sqlite3.Connection, topic_id: int, language: Code = "th", focus: str = ""
) -> StoredText | None:
    """The oldest ready text, written for `focus` (the queue's own when it's empty)."""
    row = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE topic_id = ? AND status = 'ready' "
        "AND language = ? AND focus = ? ORDER BY id LIMIT 1",
        (topic_id, language, focus),
    ).fetchone()
    return _text(row) if row else None


def ready_texts(conn: sqlite3.Connection, language: Code) -> list[StoredText]:
    """Every text written and not yet served in `language`, oldest first."""
    rows = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE status = 'ready' AND language = ? ORDER BY id",
        (language,),
    ).fetchall()
    return [_text(r) for r in rows]


def recent_texts(conn: sqlite3.Connection, language: Code, limit: int) -> list[StoredText]:
    """The newest texts in `language` that can be opened (waiting or already read), newest first."""
    rows = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE status IN ('ready', 'read') AND language = ?"
        " ORDER BY id DESC LIMIT ?",
        (language, limit),
    ).fetchall()
    return [_text(r) for r in rows]


def get_text(conn: sqlite3.Connection, text_id: int) -> StoredText | None:
    row = conn.execute(f"SELECT {_TEXT_COLUMNS} FROM texts WHERE id = ?", (text_id,)).fetchone()
    return _text(row) if row else None


_TEXT_COLUMNS = (
    "id, topic_id, title, lines, glosses, stretch, coverage, roles, form, language, grammar,"
    " translits, reason, story_id, episode, recap, genders, characters, choices, chosen,"
    " questions, forms, recap_line, recap_english, meanings, line_meanings, registers, model,"
    " created_at, title_english"
)


def _text(row: tuple[Any, ...]) -> StoredText:
    (
        text_id,
        topic_id,
        title,
        lines,
        glosses,
        stretch,
        coverage,
        roles,
        form,
        language,
        grammar,
        translits,
        reason,
        story_id,
        episode,
        recap,
        genders,
        characters,
        choices,
        chosen,
        questions,
        forms,
        recap_line,
        recap_english,
        meanings,
        line_meanings,
        registers,
        model,
        created_at,
        title_english,
    ) = row
    return StoredText(
        id=text_id,
        topic_id=topic_id,
        title=title,
        lines=tuple(
            Line(**{**ln, "quotes": tuple(ln.get("quotes") or ())}) for ln in json.loads(lines)
        ),
        glosses=json.loads(glosses),
        stretch=tuple(json.loads(stretch)),
        coverage=coverage,
        roles=json.loads(roles),
        form=form,
        language=language,
        grammar=json.loads(grammar),
        translits=json.loads(translits),
        reason=reason,
        story_id=story_id,
        episode=episode,
        recap=recap,
        genders=json.loads(genders),
        characters=json.loads(characters),
        choices=tuple(Choice(**c) for c in json.loads(choices)),
        chosen=chosen,
        questions=tuple(from_json(q) for q in json.loads(questions)),
        forms=None if forms is None else _read_forms(forms),
        recap_line=recap_line,
        recap_english=recap_english,
        meanings=json.loads(meanings),
        line_meanings={int(n): own for n, own in json.loads(line_meanings).items()},
        registers=json.loads(registers),
        model=model,
        created_at=datetime.fromisoformat(created_at) if created_at else None,
        title_english=title_english,
    )


def _read_forms(raw: str) -> dict[str, dict[str, str]]:
    """A text's kept forms. Before the preposition was asked for each word's value was its form id
    alone; it reads as {"id": it}, with no "preposition" key, which is how forms.is_current knows."""
    return {w: ({"id": v} if isinstance(v, str) else v) for w, v in json.loads(raw).items()}


def save_forms(conn: sqlite3.Connection, text_id: int, forms: dict[str, dict[str, str]]) -> None:
    """Keeps the forms Claude picked for a text's words (forms.py), which may be none: the text is
    then not asked again."""
    with conn:
        conn.execute(
            "UPDATE texts SET forms = ? WHERE id = ?",
            (json.dumps(forms, ensure_ascii=False), text_id),
        )


def save_sentence_forms(
    conn: sqlite3.Connection, language: Code, sentences: dict[str, dict[str, dict[str, str]]]
) -> None:
    """Keeps the forms picked for cards' example sentences (forms.py), by sentence; one with none
    is kept too, so it isn't asked again."""
    with conn:
        conn.executemany(
            "INSERT OR REPLACE INTO sentence_forms (language, sentence, forms) VALUES (?, ?, ?)",
            [
                (language, sentence, json.dumps(found, ensure_ascii=False))
                for sentence, found in sentences.items()
            ],
        )


def sentence_forms(
    conn: sqlite3.Connection, language: Code, sentences: list[str]
) -> dict[str, dict[str, dict[str, str]]]:
    """The forms kept for `sentences`, as {sentence: {lower-case word: form}}; a sentence never
    asked about is left out."""
    found: dict[str, dict[str, dict[str, str]]] = {}
    for i in range(0, len(sentences), 500):
        chunk = sentences[i : i + 500]
        rows = conn.execute(
            "SELECT sentence, forms FROM sentence_forms WHERE language = ?"
            f" AND sentence IN ({','.join('?' * len(chunk))})",
            (language, *chunk),
        )
        for sentence, raw in rows:
            found[sentence] = _read_forms(raw)
    return found


def save_questions(conn: sqlite3.Connection, text_id: int, questions: tuple[Question, ...]) -> None:
    with conn:
        conn.execute(
            "UPDATE texts SET questions = ? WHERE id = ?",
            (json.dumps([q.as_json() for q in questions], ensure_ascii=False), text_id),
        )


# ==== Explanations ====

# `simple` is the version asked for, not only a flag: 1 is the plainer one and 2 is the notes in the
# line's language, so the two add up (3 is both) and every answer is kept apart without a new column.


def get_explanation(
    conn: sqlite3.Connection, text_id: int, line: int, simple: int
) -> list[dict[str, str]] | None:
    row = conn.execute(
        "SELECT points FROM explanations WHERE text_id = ? AND line = ? AND simple = ?",
        (text_id, line, int(simple)),
    ).fetchone()
    return json.loads(row[0]) if row else None


def save_explanation(
    conn: sqlite3.Connection,
    text_id: int,
    line: int,
    simple: int,
    points: list[dict[str, str]],
    now: datetime,
    cost_usd: float = 0.0,
) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO explanations (text_id, line, simple, points, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                text_id,
                line,
                int(simple),
                json.dumps(points, ensure_ascii=False),
                now.isoformat(),
                cost_usd,
            ),
        )


# ==== Shelf ====


def shelf_texts(conn: sqlite3.Connection, language: Code) -> list[StoredText]:
    """The texts waiting on a language's shelf, oldest first: every ready one written for the shelf
    or a topic, not one written to practice words just studied (focus), a story episode, or one the
    learner pasted in (`own_texts`, a row of their own)."""
    rows = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE status = 'ready' AND language = ? AND focus = ''"
        " AND story_id IS NULL AND reason != 'own' ORDER BY id",
        (language,),
    ).fetchall()
    return [_text(r) for r in rows]


def own_texts(conn: sqlite3.Connection, language: Code) -> list[StoredText]:
    """The texts the learner pasted in that wait to be read in a language, oldest first, so a long
    one's parts come in order (own_text.py)."""
    rows = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE status = 'ready' AND language = ?"
        " AND reason = 'own' ORDER BY id",
        (language,),
    ).fetchall()
    return [_text(r) for r in rows]


def add_own_topic(conn: sqlite3.Connection, title: str, now: datetime) -> int:
    """A hidden topic for a pasted text's parts to be filed under (a text needs one), named after
    its title so the shelf can say what's being made; a number is added when the name is taken."""
    base = " ".join(title.split()) or "Your text"
    with conn:
        n = 1
        while True:
            name = base if n == 1 else f"{base} ({n})"
            cur = conn.execute(
                "INSERT OR IGNORE INTO topics (name, favorite, created_at, removed) VALUES (?, 0, ?, 1)",
                (name, now.isoformat()),
            )
            if cur.rowcount:
                assert cur.lastrowid is not None
                return cur.lastrowid
            n += 1


def start_own_translation(conn: sqlite3.Connection, text_id: int) -> int:
    """How many of an own text's lines a translation cut off or failed before had finished, for this
    one to go on from; 0 for one starting afresh. Counts the try before the call, so an attempt cut
    short by a restart or an error still counts."""
    with conn:
        conn.execute(
            "UPDATE texts SET own_tries = own_tries + 1, own_done = COALESCE(own_done, 0)"
            " WHERE id = ?",
            (text_id,),
        )
    return own_done(conn, text_id)


def own_done(conn: sqlite3.Connection, text_id: int) -> int:
    """How many lines a translation that stopped part way had finished; 0 when none has."""
    row = conn.execute("SELECT own_done FROM texts WHERE id = ?", (text_id,)).fetchone()
    return int(row[0] or 0) if row else 0


def save_own_run(
    conn: sqlite3.Connection, text_id: int, at: int, english: list[str], cost_usd: float
) -> None:
    """One run of an own text's translation (own_text.py): the English of its lines from line `at`
    on, and what it cost, added to the text's own cost. Kept as each run comes, so a restart loses
    no more than the run it cut off. A run that got somewhere starts the count of tries again, and
    the last one ends the translation."""
    row = conn.execute("SELECT lines FROM texts WHERE id = ?", (text_id,)).fetchone()
    if row is None:
        return
    lines = json.loads(row[0])
    for line, translated in zip(lines[at:], english, strict=False):
        line["english"] = translated
    done = at + len(english)
    with conn:
        conn.execute(
            "UPDATE texts SET lines = ?, cost_usd = cost_usd + ?, own_tries = 0, own_done = ?"
            " WHERE id = ?",
            (
                json.dumps(lines, ensure_ascii=False),
                cost_usd,
                None if done >= len(lines) else done,
                text_id,
            ),
        )


def add_own_cost(conn: sqlite3.Connection, text_id: int, cost_usd: float) -> None:
    """What a run that failed after Claude answered cost, added to the text's own."""
    with conn:
        conn.execute("UPDATE texts SET cost_usd = cost_usd + ? WHERE id = ?", (cost_usd, text_id))


def untranslated_own_texts(conn: sqlite3.Connection, tries: int) -> list[int]:
    """The own texts on the shelf or already read whose translation stopped part way, or whose lines
    have no English at all, tried fewer than `tries` times since it last got anywhere, oldest first.
    A pending one is left out: its first run has it."""
    rows = conn.execute(
        "SELECT id, lines, own_done FROM texts WHERE reason = 'own' AND status IN ('ready', 'read')"
        " AND own_tries < ? ORDER BY id",
        (tries,),
    )
    found: list[int] = []
    for text_id, raw, done in rows:
        lines = json.loads(raw)
        if lines and (
            done is not None or all(not str(ln.get("english", "")).strip() for ln in lines)
        ):
            found.append(text_id)
    return found


def _find_half_translated(conn: sqlite3.Connection) -> None:
    """Once, when `own_done` is added: own texts whose translation failed part way before then, which
    were left with English only on the runs before the failure, are marked to go on from there. Only
    where the English stops exactly at the end of a run: a line can have none of its own."""
    for text_id, raw in conn.execute(
        "SELECT id, lines FROM texts WHERE reason = 'own' AND own_done IS NULL"
    ).fetchall():
        lines = json.loads(raw)
        done = max(
            (i for i, ln in enumerate(lines, 1) if str(ln.get("english", "")).strip()), default=0
        )
        ends = accumulate(len(run) for run in chunks([str(ln["text"]) for ln in lines]))
        if 0 < done < len(lines) and done in ends:
            conn.execute("UPDATE texts SET own_done = ? WHERE id = ?", (done, text_id))


def ready_counts(conn: sqlite3.Connection) -> dict[Code, int]:
    """How many texts are waiting in each language: the shelf and the story's next episode."""
    rows = conn.execute(
        "SELECT language, COUNT(*) FROM texts WHERE status = 'ready' AND focus = '' GROUP BY language"
    )
    return {language: count for language, count in rows}


def skip_text(conn: sqlite3.Connection, text_id: int) -> bool:
    """Takes a text waiting on the shelf off it unread (Not this). Returns whether one was."""
    with conn:
        cur = conn.execute(
            "UPDATE texts SET status = 'skipped' WHERE id = ? AND status = 'ready'", (text_id,)
        )
    return cur.rowcount > 0


def topic_name(conn: sqlite3.Connection, topic_id: int) -> str:
    row = conn.execute("SELECT name FROM topics WHERE id = ?", (topic_id,)).fetchone()
    return row[0] if row else ""


# ==== Stories ====


@dataclass(frozen=True)
class Story:
    id: int
    language: Code
    topic_id: int  # a hidden topic of its own, which its episodes are filed under
    about: str
    title: str
    cast: str
    plan: str  # where the season is heading, from the latest episode
    # The voice each speaking character was given, by name: fixed once given, for every episode.
    voices: dict[str, CastVoice] = field(default_factory=dict)
    # Running (its next episode is written once the last is read), or ended.
    active: bool = True
    # The running story the shelf's card shows; at most one per language.
    pinned: bool = False
    # Its characters, one entry each with the facts the episodes gave (xray.py).
    characters: list[dict[str, Any]] = field(default_factory=list)
    # The kind of story asked for (genre.py), told to the model for every episode.
    genre: Genre = "any"
    # How each speaking character talks, by name, one line each (cast.parse_speech): kept from
    # one episode to the next so a character's pronouns and particles don't drift.
    speech: dict[str, str] = field(default_factory=dict)


def start_story(
    conn: sqlite3.Connection, language: Code, about: str, now: datetime, genre: Genre = "any"
) -> Story:
    """Starts a new story in a language. The stories already running keep running; the new one is
    pinned to the shelf's card only when none is."""
    with conn:
        # Episodes need a topic; the story's is removed, so it's never listed or offered. Its
        # name only has to be unique: the next story's number.
        (number,) = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM stories").fetchone()
        cur = conn.execute(
            "INSERT INTO topics (name, favorite, created_at, removed) VALUES (?, 0, ?, 1)",
            (f"Ongoing story {number}", now.isoformat()),
        )
        topic_id = cur.lastrowid
        pinned = _pinned_id(conn, language) is None
        cur = conn.execute(
            "INSERT INTO stories (language, topic_id, about, created_at, pinned, genre)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (language, topic_id, about, now.isoformat(), int(pinned), genre),
        )
    story = get_story(conn, cur.lastrowid or 0)
    assert story is not None
    return story


def get_story(conn: sqlite3.Connection, story_id: int) -> Story | None:
    row = conn.execute(
        "SELECT id, language, topic_id, about, title, cast_, plan, voices, active, pinned,"
        " characters, genre, speech FROM stories WHERE id = ?",
        (story_id,),
    ).fetchone()
    if not row:
        return None
    voices = {name: CastVoice(**v) for name, v in json.loads(row[7]).items()}
    (
        story_id,
        language,
        topic_id,
        about,
        title,
        cast_,
        plan,
        _,
        active,
        pinned,
        characters,
        genre,
        speech,
    ) = row
    return Story(
        story_id,
        language,
        topic_id,
        about,
        title,
        cast_,
        plan,
        voices,
        bool(active),
        bool(pinned),
        json.loads(characters),
        genre,
        json.loads(speech),
    )


def add_story_voices(conn: sqlite3.Connection, story_id: int, new: dict[str, CastVoice]) -> None:
    """Gives a story's new characters their voices. A character who has one keeps it."""
    if not new:
        return
    with conn:
        (voices,) = conn.execute("SELECT voices FROM stories WHERE id = ?", (story_id,)).fetchone()
        kept = json.loads(voices)
        for name, voice in new.items():
            kept.setdefault(name, voice.__dict__)
        conn.execute(
            "UPDATE stories SET voices = ? WHERE id = ?",
            (json.dumps(kept, ensure_ascii=False), story_id),
        )


def set_story_speech(
    conn: sqlite3.Connection, story_id: int, given: tuple[tuple[str, str], ...]
) -> None:
    """Keeps how an episode said its characters speak. A character listed again has its line
    replaced (the story changed how they talk, e.g. two people grew close); one matching a name
    already kept by case only is kept under that name."""
    if not given:
        return
    with conn:
        (raw,) = conn.execute("SELECT speech FROM stories WHERE id = ?", (story_id,)).fetchone()
        kept: dict[str, str] = json.loads(raw)
        for name, speech in given:
            kept[find(kept, name) or name] = speech
        conn.execute(
            "UPDATE stories SET speech = ? WHERE id = ?",
            (json.dumps(kept, ensure_ascii=False), story_id),
        )


def add_story_characters(
    conn: sqlite3.Connection,
    story_id: int,
    new: tuple[xray.Told, ...],
    episode: int,
) -> None:
    """Adds what an episode told about the story's characters (xray.merge)."""
    if not new:
        return
    with conn:
        (raw,) = conn.execute("SELECT characters FROM stories WHERE id = ?", (story_id,)).fetchone()
        merged = xray.merge(json.loads(raw), new, episode)
        conn.execute(
            "UPDATE stories SET characters = ? WHERE id = ?",
            (json.dumps(merged, ensure_ascii=False), story_id),
        )


def add_story_spellings(conn: sqlite3.Connection, story_id: int, written: dict[str, str]) -> None:
    """Notes how the lines spell characters' names (xray.add_spelling), by the name each is kept under."""
    if not written:
        return
    with conn:
        (raw,) = conn.execute("SELECT characters FROM stories WHERE id = ?", (story_id,)).fetchone()
        known = json.loads(raw)
        for character in known:
            xray.add_spelling(character, written.get(character["name"], ""))
        conn.execute(
            "UPDATE stories SET characters = ? WHERE id = ?",
            (json.dumps(known, ensure_ascii=False), story_id),
        )


def _pinned_id(conn: sqlite3.Connection, language: Code) -> int | None:
    row = conn.execute(
        "SELECT id FROM stories WHERE language = ? AND active = 1 AND pinned = 1", (language,)
    ).fetchone()
    return row[0] if row else None


def pinned_story(conn: sqlite3.Connection, language: Code) -> Story | None:
    """The story the shelf's card shows: the one pinned, else the newest running one."""
    row = conn.execute(
        "SELECT id FROM stories WHERE language = ? AND active = 1"
        " ORDER BY pinned DESC, id DESC LIMIT 1",
        (language,),
    ).fetchone()
    return get_story(conn, row[0]) if row else None


def stories(conn: sqlite3.Connection, language: Code, running_only: bool = False) -> list[Story]:
    """A language's stories: the running ones first, then the ended, newest first in each."""
    where = " AND active = 1" if running_only else ""
    rows = conn.execute(
        f"SELECT id FROM stories WHERE language = ?{where} ORDER BY active DESC, id DESC",
        (language,),
    ).fetchall()
    return [s for (story_id,) in rows if (s := get_story(conn, story_id))]


def pin_story(conn: sqlite3.Connection, story_id: int) -> bool:
    """Pins a running story to the shelf's card in place of the one there. Returns whether it was
    a running story."""
    story = get_story(conn, story_id)
    if story is None or not story.active:
        return False
    with conn:
        conn.execute("UPDATE stories SET pinned = 0 WHERE language = ?", (story.language,))
        conn.execute("UPDATE stories SET pinned = 1 WHERE id = ?", (story_id,))
    return True


def end_story(conn: sqlite3.Connection, story_id: int) -> bool:
    """Ends a story: no more episodes are written, and its episodes stay in Past texts. One that
    was pinned leaves the card to the newest running story. Returns whether it was running."""
    story = get_story(conn, story_id)
    if story is None or not story.active:
        return False
    with conn:
        conn.execute("UPDATE stories SET active = 0, pinned = 0 WHERE id = ?", (story_id,))
        if story.pinned:
            # The card passes to the newest running story, pinned so it stays put.
            conn.execute(
                "UPDATE stories SET pinned = 1 WHERE id = (SELECT MAX(id) FROM stories"
                " WHERE language = ? AND active = 1)",
                (story.language,),
            )
    return True


def continue_story(conn: sqlite3.Connection, story_id: int) -> bool:
    """Runs an ended story again: its next episode is written as for any running story. Pinned
    when no story is. Returns whether it had ended."""
    story = get_story(conn, story_id)
    if story is None or story.active:
        return False
    pinned = _pinned_id(conn, story.language) is None
    with conn:
        conn.execute(
            "UPDATE stories SET active = 1, pinned = ? WHERE id = ?", (int(pinned), story_id)
        )
    return True


def name_story(conn: sqlite3.Connection, story_id: int, title: str, cast: str) -> None:
    """Records the name and cast the first episode gave the story, where it has none yet."""
    with conn:
        conn.execute(
            "UPDATE stories SET title = CASE WHEN title = '' THEN ? ELSE title END,"
            " cast_ = CASE WHEN cast_ = '' THEN ? ELSE cast_ END WHERE id = ?",
            (title, cast, story_id),
        )


def set_story_plan(conn: sqlite3.Connection, story_id: int, plan: str) -> None:
    """Replaces where the season is heading with the latest episode's; an episode that gave none
    leaves the last in place."""
    if plan:
        with conn:
            conn.execute("UPDATE stories SET plan = ? WHERE id = ?", (plan, story_id))


def waiting_episode(
    conn: sqlite3.Connection, story_id: int, pending: bool = False
) -> StoredText | None:
    """The story's episode waiting to be read, if there is one; with `pending`, one still having
    its audio made counts too."""
    statuses = "('pending', 'ready')" if pending else "('ready')"
    row = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE story_id = ? AND status IN {statuses}"
        " ORDER BY episode LIMIT 1",
        (story_id,),
    ).fetchone()
    return _text(row) if row else None


def episodes(conn: sqlite3.Connection, story_id: int) -> list[StoredText]:
    """A story's episodes, first to last, leaving out drafts that were dropped."""
    rows = conn.execute(
        f"SELECT {_TEXT_COLUMNS} FROM texts WHERE story_id = ? AND status IN ('pending', 'ready',"
        " 'read') ORDER BY episode, id",
        (story_id,),
    ).fetchall()
    return [_text(r) for r in rows]


# ==== Readings ====


def log_reading(conn: sqlite3.Connection, text_id: int, reading: Reading, now: datetime) -> None:
    """Records one session with a text. The text leaves the ready queue either way, so the same
    text isn't served twice."""
    row = conn.execute("SELECT language FROM texts WHERE id = ?", (text_id,)).fetchone()
    language: Code = row[0] if row else "th"
    with conn:
        conn.execute(
            """INSERT INTO readings (text_id, logged_at, language, mode, rating, finished,
                   words_glossed, words_flagged, audio_speed, listen_only, seconds, check_right,
                   check_asked, quiz_right, quiz_wrong, ear_right, ear_asked, tokens, known_tokens,
                   looked_up_tokens, known_types, looked_up_types, listened_seconds)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text_id,
                now.isoformat(),
                LOG_LANGUAGE[language],
                MODE,
                reading.rating,
                int(reading.finished),
                json.dumps(list(reading.words_glossed), ensure_ascii=False),
                json.dumps(list(reading.words_flagged), ensure_ascii=False),
                reading.audio_speed,
                int(reading.listen_only),
                reading.seconds,
                reading.check_right,
                reading.check_asked,
                json.dumps(list(reading.quiz_right), ensure_ascii=False),
                json.dumps(list(reading.quiz_wrong), ensure_ascii=False),
                reading.ear_right,
                reading.ear_asked,
                *(
                    (
                        r.tokens,
                        r.known_tokens,
                        r.looked_up_tokens,
                        r.known_types,
                        r.looked_up_types,
                    )
                    if (r := reading.recognition)
                    else (None,) * 5
                ),
                min(reading.listened_seconds, reading.seconds),
            ),
        )
        # Only a text that was served: a dropped or skipped one keeps its status, so the costs
        # still count it as what it was.
        conn.execute(
            "UPDATE texts SET status = 'read' WHERE id = ? AND status = 'ready'", (text_id,)
        )


def reading_seconds(conn: sqlite3.Connection, start: datetime, end: datetime) -> int:
    """Seconds spent reading and listening between two times (naive UTC, the engine's clock), in
    every language, as the app logged each session, videos and episodes played included (audio
    lessons aren't: `input_time` counts those)."""
    return int(
        conn.execute(
            """SELECT COALESCE(SUM(seconds), 0) FROM (
                 SELECT MIN(seconds, ?) AS seconds, logged_at AS at FROM readings
                 UNION ALL SELECT seconds, at FROM heard_media WHERE kind != 'lesson'
               ) WHERE at >= ? AND at < ?""",
            (MAX_SESSION_SECONDS, start.isoformat(), end.isoformat()),
        ).fetchone()[0]
    )


def reading_seconds_by_language(
    conn: sqlite3.Connection, start: datetime, end: datetime
) -> dict[str, int]:
    """Seconds spent reading alone, by the language of the text each session was on (a language
    with no time is left out), so another app can count one language's reading. Listening isn't
    reading (the owner's choice, 31 December 2026): what played with the words hidden, and videos
    and podcasts played, are left out, as `input_time` counts them."""
    return {
        language: int(seconds)
        for language, seconds in conn.execute(
            """SELECT x.language, SUM(CASE WHEN r.listen_only THEN 0 ELSE
                          MIN(r.seconds, ?) - MIN(r.listened_seconds, r.seconds, ?) END)
                 FROM readings r JOIN texts x ON x.id = r.text_id
                WHERE r.logged_at >= ? AND r.logged_at < ? GROUP BY x.language""",
            (MAX_SESSION_SECONDS, MAX_SESSION_SECONDS, start.isoformat(), end.isoformat()),
        )
        if seconds
    }


FRANKI_COUNTS_KEY = "franki_counts"


@dataclass(frozen=True)
class FrankiCounts:
    """What Franki's deck list said, the last time Franki reported it: the cards due (reviews and
    learning) and the new cards still to come today, its progress gates included."""

    due: int
    new: int
    reported_at: datetime  # naive UTC, the engine's clock


def save_franki_counts(conn: sqlite3.Connection, counts: FrankiCounts) -> None:
    value = {"due": counts.due, "new": counts.new, "reported_at": counts.reported_at.isoformat()}
    with conn:
        _set_meta(conn, FRANKI_COUNTS_KEY, json.dumps(value))


def load_franki_counts(conn: sqlite3.Connection) -> FrankiCounts | None:
    raw = _get_meta(conn, FRANKI_COUNTS_KEY)
    if not raw:
        return None
    try:
        v = json.loads(raw)
        return FrankiCounts(int(v["due"]), int(v["new"]), datetime.fromisoformat(v["reported_at"]))
    except (ValueError, KeyError, TypeError):
        return None


FRANKI_WANIKANI_KEY = "franki_wanikani"


@dataclass(frozen=True)
class FrankiWaniKaniBatch:
    at: datetime  # aware
    count: int


@dataclass(frozen=True)
class FrankiWaniKani:
    """WaniKani as Franki last reported it for dundundun's WaniKani tasks: the reviews up now and
    coming, the lessons available and started today, and the items at Apprentice, with the words
    Franki studies itself already left out."""

    reviews_now: int
    upcoming: list[FrankiWaniKaniBatch]
    lessons_now: int
    lessons_done: int
    apprentice: int | None
    reported_at: datetime  # naive UTC, the engine's clock


def save_franki_wanikani(conn: sqlite3.Connection, value: FrankiWaniKani) -> None:
    raw = {
        "reviews_now": value.reviews_now,
        "upcoming": [{"at": b.at.isoformat(), "count": b.count} for b in value.upcoming],
        "lessons_now": value.lessons_now,
        "lessons_done": value.lessons_done,
        "apprentice": value.apprentice,
        "reported_at": value.reported_at.isoformat(),
    }
    with conn:
        _set_meta(conn, FRANKI_WANIKANI_KEY, json.dumps(raw))


def load_franki_wanikani(conn: sqlite3.Connection) -> FrankiWaniKani | None:
    raw = _get_meta(conn, FRANKI_WANIKANI_KEY)
    if not raw:
        return None
    try:
        v = json.loads(raw)
        apprentice = v["apprentice"]
        return FrankiWaniKani(
            int(v["reviews_now"]),
            [
                FrankiWaniKaniBatch(datetime.fromisoformat(b["at"]), int(b["count"]))
                for b in v["upcoming"]
            ],
            int(v["lessons_now"]),
            int(v["lessons_done"]),
            None if apprentice is None else int(apprentice),
            datetime.fromisoformat(v["reported_at"]),
        )
    except (ValueError, KeyError, TypeError):
        return None


FRANKI_CRAMS_KEY = "franki_crams"


@dataclass(frozen=True)
class FrankiCram:
    """One of Franki's crams (Practice, Cram: the plan for a day coming up, a lesson or a trip), as
    Franki last reported it for dundundun's cram tasks. Kept in the Anki collection otherwise (the
    MCP reads it there); this is the copy dundundun reads. Instants are as Franki sent them (ISO, with their offset)."""

    id: str
    name: str
    date: str  # YYYY-MM-DD, its day
    ends_at: str  # when its day ends: practice runs until then
    practiced_at: str | None  # when its latest practice round ended
    finished_at: str | None  # when its Finish was pressed
    # What its Next card asks for on one study day: {kind, text, on, tomorrow}, as Franki sent it;
    # None from an app built before it sent one.
    next_step: dict[str, Any] | None = None


@dataclass(frozen=True)
class FrankiCrams:
    crams: list[FrankiCram]
    reported_at: datetime  # naive UTC, the engine's clock


def save_franki_crams(conn: sqlite3.Connection, crams: FrankiCrams) -> None:
    value = {
        "crams": [asdict(c) for c in crams.crams],
        "reported_at": crams.reported_at.isoformat(),
    }
    with conn:
        _set_meta(conn, FRANKI_CRAMS_KEY, json.dumps(value))


def load_franki_crams(conn: sqlite3.Connection) -> FrankiCrams | None:
    """The crams Franki last reported, or None if it never has."""
    raw = _get_meta(conn, FRANKI_CRAMS_KEY)
    if not raw:
        return None
    try:
        v = json.loads(raw)
        return FrankiCrams(
            [FrankiCram(**c) for c in v["crams"]], datetime.fromisoformat(v["reported_at"])
        )
    except (ValueError, KeyError, TypeError):
        return None


def last_finished_reading(conn: sqlite3.Connection, language: Code) -> datetime | None:
    """When a text in the language was last read to the end (naive UTC, the engine's clock), or None.
    One only listened to isn't read (the owner's choice, 31 December 2026)."""
    row = conn.execute(
        """SELECT MAX(r.logged_at) FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND r.listen_only = 0 AND x.language = ?""",
        (language,),
    ).fetchone()
    return datetime.fromisoformat(row[0]) if row and row[0] else None


def last_story_reading(conn: sqlite3.Connection, story_id: int) -> datetime | None:
    """When an episode of the story was last read to the end (naive UTC, the engine's clock), or None."""
    row = conn.execute(
        """SELECT MAX(r.logged_at) FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND x.story_id = ?""",
        (story_id,),
    ).fetchone()
    return datetime.fromisoformat(row[0]) if row and row[0] else None


@dataclass(frozen=True)
class Progress:
    """Finished readings since a date: what the Milestone 1 exit check reads (docs/read-and-listen/brief.md)."""

    finished: int
    median_coverage: float | None
    ratings: dict[str, int]  # too_easy, about_right, too_hard, and none for unrated
    # The check after reading, over the readings it was taken with: how many, and the answers right
    # of those asked (None when it wasn't taken).
    checked: int = 0
    check_right: int = 0
    check_asked: int = 0
    # Over the finished readings that kept them: how many, and their words summed (recognition.py).
    recognition_texts: int = 0
    recognition: Recognition | None = None


def progress(conn: sqlite3.Connection, since: datetime, language: Code = "th") -> Progress:
    rows = conn.execute(
        """SELECT x.coverage, r.rating, r.check_right, r.check_asked, r.tokens, r.known_tokens,
                  r.looked_up_tokens, r.known_types, r.looked_up_types, r.listen_only
           FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND r.logged_at >= ? AND x.language = ?""",
        (since.isoformat(), language),
    ).fetchall()
    ratings = {"too_easy": 0, "about_right": 0, "too_hard": 0, "none": 0}
    for row in rows:
        ratings[row[1] or "none"] += 1
    coverages = [row[0] for row in rows]
    median = statistics.median(coverages) if coverages else None
    checks = [(row[2], row[3]) for row in rows if row[3]]
    kept = [row[4:9] for row in rows if row[4] is not None]
    return Progress(
        # Texts read: one only listened to isn't counted, though its check still is.
        sum(1 for row in rows if not row[9]),
        median,
        ratings,
        len(checks),
        sum(right for right, _ in checks),
        sum(asked for _, asked in checks),
        len(kept),
        Recognition(*(sum(column) for column in zip(*kept, strict=True))) if kept else None,
    )


# The most one reading or listening counts toward the time totals. The app counts only the time the
# text was in front of the learner or playing, but a reading logged by an older app is the whole time
# the text sat open, which could be hours. A text takes far less than this to read or hear.
MAX_SESSION_SECONDS = 60 * 60


@dataclass(frozen=True)
class InputTime:
    """How long one language was read and listened to since a date, in seconds, and when a text of
    it was last read to the end (naive UTC), ever."""

    language: str
    reading_seconds: int
    listening_seconds: int
    last_read_at: datetime | None


def input_time(conn: sqlite3.Connection, since: datetime) -> list[InputTime]:
    """Each language's time since `since`, for every language with a text ever read: reading is the
    time logged on texts read (`readings.seconds`), listening the time on texts played with their
    words hidden (all of one only listened to, `listen_only`, and `listened_seconds` of one read
    too), plus each text heard again (`listens.seconds`; one sent by an app older
    than that has none, and isn't counted) and the audio lessons, videos and episodes played
    (`heard_media`). Only reports: nothing reads it to steer a text or grade a card."""
    times: dict[str, list[int]] = {}
    last: dict[str, datetime] = {}
    for language, seconds, listened, listen_only, logged_at, finished in conn.execute(
        """SELECT x.language, r.seconds, r.listened_seconds, r.listen_only, r.logged_at, r.finished
           FROM readings r JOIN texts x ON x.id = r.text_id"""
    ):
        at = datetime.fromisoformat(logged_at)
        entry = times.setdefault(language, [0, 0])
        if at >= since:
            whole = min(int(seconds), MAX_SESSION_SECONDS)
            heard = whole if listen_only else min(int(listened), whole)
            entry[0] += whole - heard
            entry[1] += heard
        if finished and not listen_only and (language not in last or at > last[language]):
            last[language] = at
    for language, seconds in conn.execute(
        """SELECT x.language, l.seconds FROM listens l JOIN texts x ON x.id = l.text_id
           WHERE l.seconds IS NOT NULL AND l.listened_at >= ?""",
        (since.isoformat(),),
    ):
        times.setdefault(language, [0, 0])[1] += min(int(seconds), MAX_SESSION_SECONDS)
    for language, seconds in conn.execute(
        "SELECT language, SUM(seconds) FROM heard_media WHERE at >= ? GROUP BY language",
        (since.isoformat(),),
    ):
        times.setdefault(language, [0, 0])[1] += int(seconds)
    return [
        InputTime(language, reading, listening, last.get(language))
        for language, (reading, listening) in times.items()
    ]


@dataclass(frozen=True)
class Spending:
    """What texts cost Claude since a date. Every text written counts: a dropped one (it missed the
    floor and was never served) cost as much as any other."""

    read: int
    waiting: int  # written and not read yet ("pending" while its audio is made, or "ready")
    dropped: int
    attempts: int  # Claude conversations' answers, summed over the texts
    cost_usd: float  # Claude's alone; Azure's is worked out from `audio_chars`
    skipped: int = 0  # taken off the shelf unread (Not this)
    audio_chars: int = 0  # characters Azure spoke for these texts, re-recordings included

    @property
    def texts(self) -> int:
        return self.read + self.waiting + self.dropped + self.skipped


def spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, Spending]:
    """Each language with a text written since `since`, the most spent first. A text's audio counts
    wherever it was recorded: a re-recording months later is still that text's cost."""
    by_language: dict[Code, dict[str, Any]] = {}
    for language, status, count, attempts, cost, chars in conn.execute(
        """SELECT language, status, COUNT(*), SUM(attempts), SUM(cost_usd), SUM(audio_chars)
           FROM texts WHERE created_at >= ? GROUP BY language, status""",
        (since.isoformat(),),
    ):
        row = by_language.setdefault(
            language,
            {
                "read": 0,
                "waiting": 0,
                "dropped": 0,
                "skipped": 0,
                "attempts": 0,
                "cost": 0.0,
                "chars": 0,
            },
        )
        row[status if status in ("read", "dropped", "skipped") else "waiting"] += count
        row["attempts"] += attempts
        row["cost"] += cost
        row["chars"] += chars
    out = {
        language: Spending(
            r["read"],
            r["waiting"],
            r["dropped"],
            r["attempts"],
            r["cost"],
            r["skipped"],
            r["chars"],
        )
        for language, r in by_language.items()
    }
    return dict(sorted(out.items(), key=lambda item: -item[1].cost_usd))


def add_audio_chars(conn: sqlite3.Connection, text_id: int, characters: int) -> None:
    """Adds the characters Azure just spoke for a text to what it has cost so far."""
    with conn:
        conn.execute(
            "UPDATE texts SET audio_chars = audio_chars + ? WHERE id = ?", (characters, text_id)
        )


_AUDIO_CHARS_COUNTED = "audio_chars_counted"


def texts_missing_audio_chars(conn: sqlite3.Connection) -> list[StoredText] | None:
    """The texts with no audio count, for a one-time estimate from the audio already on the volume
    (the characters were not counted before this). None once that has been done."""
    if _get_meta(conn, _AUDIO_CHARS_COUNTED):
        return None
    rows = conn.execute(f"SELECT {_TEXT_COLUMNS} FROM texts WHERE audio_chars = 0").fetchall()
    return [_text(r) for r in rows]


def mark_audio_chars_counted(conn: sqlite3.Connection) -> None:
    with conn:
        _set_meta(conn, _AUDIO_CHARS_COUNTED, "1")


def get_phrase_explanation(
    conn: sqlite3.Connection, text_id: int, line: int, phrase: str, simple: int
) -> dict[str, Any] | None:
    row = conn.execute(
        "SELECT answer FROM phrase_explanations"
        " WHERE text_id = ? AND line = ? AND phrase = ? AND simple = ?",
        (text_id, line, phrase, int(simple)),
    ).fetchone()
    return json.loads(row[0]) if row else None


def save_phrase_explanation(
    conn: sqlite3.Connection,
    text_id: int,
    line: int,
    phrase: str,
    simple: int,
    answer: dict[str, Any],
    now: datetime,
    cost_usd: float = 0.0,
) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO phrase_explanations"
            " (text_id, line, phrase, simple, answer, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                text_id,
                line,
                phrase,
                int(simple),
                json.dumps(answer, ensure_ascii=False),
                now.isoformat(),
                cost_usd,
            ),
        )


# How long a phrase's conversation is kept after its last answer.
PHRASE_CHAT_TTL = timedelta(hours=2)


def get_phrase_chat(
    conn: sqlite3.Connection, text_id: int, line: int, phrase: str, now: datetime
) -> list[dict[str, str]]:
    """The kept conversation about a phrase, or none once PHRASE_CHAT_TTL has passed since its last answer."""
    row = conn.execute(
        "SELECT turns FROM phrase_chats"
        " WHERE text_id = ? AND line = ? AND phrase = ? AND updated_at >= ?",
        (text_id, line, phrase, (now - PHRASE_CHAT_TTL).isoformat()),
    ).fetchone()
    return json.loads(row[0]) if row else []


def save_phrase_chat(
    conn: sqlite3.Connection,
    text_id: int,
    line: int,
    phrase: str,
    turns: list[dict[str, str]],
    now: datetime,
) -> None:
    with conn:
        conn.execute(
            "DELETE FROM phrase_chats WHERE updated_at < ?", ((now - PHRASE_CHAT_TTL).isoformat(),)
        )
        conn.execute(
            "INSERT OR REPLACE INTO phrase_chats (text_id, line, phrase, turns, updated_at)"
            " VALUES (?, ?, ?, ?, ?)",
            (text_id, line, phrase, json.dumps(turns, ensure_ascii=False), now.isoformat()),
        )


def get_form_explanation(
    conn: sqlite3.Connection, text_id: int, line: int, word: str
) -> dict[str, Any] | None:
    row = conn.execute(
        "SELECT answer FROM form_explanations WHERE text_id = ? AND line = ? AND word = ?",
        (text_id, line, word),
    ).fetchone()
    kept = json.loads(row[0]) if row else None
    # An answer kept before the explanation became short parts is a list of paragraphs: not
    # shown, so it's asked again (and replaced) on the next tap.
    return kept if isinstance(kept, dict) else None


def save_form_explanation(
    conn: sqlite3.Connection,
    text_id: int,
    line: int,
    word: str,
    answer: dict[str, Any],
    now: datetime,
    cost_usd: float = 0.0,
) -> None:
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO form_explanations"
            " (text_id, line, word, answer, created_at, cost_usd) VALUES (?, ?, ?, ?, ?, ?)",
            (
                text_id,
                line,
                word,
                json.dumps(answer, ensure_ascii=False),
                now.isoformat(),
                cost_usd,
            ),
        )


def explanation_spending(
    conn: sqlite3.Connection, since: datetime
) -> dict[Code, tuple[int, float]]:
    """Each language with a line or a phrase explained, or a question asked about a phrase, since `since`: how many answers were asked for (a plainer version counts again, and so does a
    call that failed after Claude answered, from `call_costs`) and what they cost Claude."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            """SELECT language, COUNT(*), SUM(cost_usd) FROM (
                   SELECT t.language, e.created_at, e.cost_usd FROM (
                       SELECT text_id, created_at, cost_usd FROM explanations
                       UNION ALL SELECT text_id, created_at, cost_usd FROM phrase_explanations
                       UNION ALL SELECT text_id, created_at, cost_usd FROM form_explanations
                   ) e JOIN texts t ON t.id = e.text_id
                   UNION ALL SELECT language, created_at, cost_usd FROM call_costs
                       WHERE feature IN ('explain', 'phrase', 'form_explain', 'ask_phrase')
               ) WHERE created_at >= ? GROUP BY language ORDER BY SUM(cost_usd) DESC""",
            (since.isoformat(),),
        )
    }


# What a row of `call_costs` was for. A failed "explain", "phrase" or "form_explain" call counts with
# the answers kept for those (`explanation_spending`).
CallFeature = Literal[
    "explain",
    "phrase",
    "form_explain",
    "mnemonics",
    "recording",
    "note_queue",
    "questions",
    "forms",
    "production",
    "situations",
    "lessons",
    "lesson_topics",
    "cram_themes",
    "cram_words",
    "cram_phrases",
    "cram_say",
    "ipa",
    "aspect",
    "ask_card",
    "ask_phrase",
    "fix_card",
    "wanikani_senses",
    "lesson_words",
    "topic_image",
    "rare_words",
    "word_lookup",
    "grammar_lessons",
    "written_points",
    "journal",
    "transcribe",
    "photo",
    "xray_spellings",
    "editing",
    "weekly_test",  # the weekly test, since removed: its past costs are still in call_costs
    "talk",
    "unit_cards",
]


def save_call_cost(
    conn: sqlite3.Connection,
    feature: CallFeature,
    language: str,
    now: datetime,
    cost_usd: float = 0.0,
    audio_chars: int = 0,
) -> None:
    """What one call cost, when nothing else keeps it (the `call_costs` table). `language` is a
    language code, or empty for a recording."""
    with conn:
        conn.execute(
            "INSERT INTO call_costs (feature, language, created_at, cost_usd, audio_chars)"
            " VALUES (?, ?, ?, ?, ?)",
            (feature, language, now.isoformat(), cost_usd, audio_chars),
        )


def mnemonic_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with memory hints asked for since `since`: how many calls (failed ones
    included) and what they cost Claude."""
    return _feature_spending(conn, "mnemonics", since)


def question_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with questions written for the check after reading since `since`: how many
    calls (failed ones included) and what they cost Claude."""
    return _feature_spending(conn, "questions", since)


def production_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with the owner's own writing checked since `since` (production.py): how many
    calls (failed ones included) and what they cost Claude."""
    return _feature_spending(conn, "production", since)


def situation_spending(
    conn: sqlite3.Connection, since: datetime
) -> tuple[dict[Code, tuple[int, float]], int]:
    """Situations since `since` (situations.py): each language's calls (a turn, or the feedback at
    the end, failed calls included) and what they cost Claude, and the characters Azure spoke. A
    line spoken slowly is a clip with no Claude call, so it adds to the characters, not the calls."""
    (chars,) = conn.execute(
        "SELECT SUM(audio_chars) FROM call_costs WHERE feature = 'situations' AND created_at >= ?",
        (since.isoformat(),),
    ).fetchone()
    return _feature_spending(conn, "situations", since, calls_only=True), int(chars or 0)


def lesson_spending(
    conn: sqlite3.Connection, since: datetime
) -> tuple[dict[Code, tuple[int, float]], int]:
    """Audio lessons since `since` (lesson.py): each language's lessons made (failed ones included)
    and what Claude charged for writing them, and the characters Azure spoke."""
    (chars,) = conn.execute(
        "SELECT SUM(audio_chars) FROM call_costs WHERE feature = 'lessons' AND created_at >= ?",
        (since.isoformat(),),
    ).fetchone()
    return _feature_spending(conn, "lessons", since), int(chars or 0)


def topic_image_spending(
    conn: sqlite3.Connection, since: datetime
) -> dict[Code, tuple[int, float]]:
    """Each language with images read for a topic's title since `since` (topic_image.py): how many
    calls (failed ones included) and what they cost Claude."""
    return _feature_spending(conn, "topic_image", since)


def lesson_topic_spending(
    conn: sqlite3.Connection, since: datetime
) -> dict[Code, tuple[int, float]]:
    """Each language with lesson topics suggested since `since` (lesson_topics.py): how many calls
    (failed ones included) and what they cost Claude."""
    return _feature_spending(conn, "lesson_topics", since)


def cram_theme_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with cram themes suggested since `since` (cram_themes.py): how many calls
    (failed ones included) and what they cost Claude."""
    return _feature_spending(conn, "cram_themes", since)


def form_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with word forms picked since `since` (forms.py): how many calls (failed ones
    included) and what they cost Claude."""
    return _feature_spending(conn, "forms", since)


# The `call_costs` features /api/costs reports under a section of their own (each one's
# *_spending above, `explanation_spending`, `queue_spending`, `recording_spending`). Every other
# feature is in `other_call_spending`, so a new one is reported without anyone remembering to.
REPORTED_FEATURES: frozenset[CallFeature] = frozenset(
    {
        "explain",
        "phrase",
        "form_explain",
        "ask_phrase",
        "mnemonics",
        "recording",
        "note_queue",
        "questions",
        "forms",
        "production",
        "situations",
        "lessons",
        "lesson_topics",
        "cram_themes",
        "ipa",
        "topic_image",
    }
)


# A `call_costs` row that is a call to Claude, as against a clip Azure recorded with no Claude call
# (characters and no cost: a grammar lesson's example, a situation's line spoken slowly), which
# adds to the audio but isn't one more call. A call that failed after Claude answered cost
# something, so it counts. Not for `lessons` or `recording`, where each row is a lesson or a
# recording whether Claude wrote it or not.
_CLAUDE_CALL = "(cost_usd > 0 OR audio_chars = 0)"


@dataclass(frozen=True)
class FeatureSpending:
    """One `call_costs` feature's Claude calls since a date (failed ones included), what they cost
    Claude, and the characters Azure spoke for it."""

    asked: int
    cost_usd: float
    audio_chars: int


def other_call_spending(conn: sqlite3.Connection, since: datetime) -> dict[str, FeatureSpending]:
    """Each `call_costs` feature with no section of its own in /api/costs (`REPORTED_FEATURES`),
    with calls or audio since `since`: its Claude calls, what they cost, and the characters Azure
    spoke for it, so a feature's audio is counted without a section of its own either."""
    reported = sorted(REPORTED_FEATURES)
    marks = ", ".join("?" for _ in reported)
    return {
        feature: FeatureSpending(int(asked), cost, int(chars))
        for feature, asked, cost, chars in conn.execute(
            f"SELECT feature, SUM({_CLAUDE_CALL}), SUM(cost_usd), SUM(audio_chars) FROM call_costs"
            f" WHERE feature NOT IN ({marks}) AND created_at >= ?"
            " GROUP BY feature ORDER BY SUM(cost_usd) DESC",
            (*reported, since.isoformat()),
        )
    }


def _feature_spending(
    conn: sqlite3.Connection, feature: CallFeature, since: datetime, *, calls_only: bool = False
) -> dict[Code, tuple[int, float]]:
    """Each language's rows of `feature` since `since` and what they cost Claude; with
    `calls_only`, its Claude calls alone, leaving out clips recorded with no call (`_CLAUDE_CALL`)."""
    calls = f" AND {_CLAUDE_CALL}" if calls_only else ""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM call_costs"
            f" WHERE feature = ? AND created_at >= ?{calls}"
            " GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (feature, since.isoformat()),
        )
    }


def recording_spending(conn: sqlite3.Connection, since: datetime) -> tuple[int, int]:
    """Cards recorded by an Azure voice since `since`, and the characters Azure billed for them."""
    count, chars = conn.execute(
        "SELECT COUNT(*), SUM(audio_chars) FROM call_costs"
        " WHERE feature = 'recording' AND created_at >= ?",
        (since.isoformat(),),
    ).fetchone()
    return int(count), int(chars or 0)


def practiced_days(
    conn: sqlite3.Connection,
    before: datetime,
    language: Code = "th",
    rollover: int = DEFAULT_ROLLOVER,
    zone: tzinfo | None = None,
) -> dict[str, int]:
    """For each word that was a stretch word in a text read before `before`, the number of
    different study days it was one (study_day.py: the owner's day, not UTC's)."""
    rows = conn.execute(
        """SELECT r.logged_at, x.stretch FROM readings r
           JOIN texts x ON x.id = r.text_id WHERE r.logged_at < ? AND x.language = ?""",
        (before.isoformat(), language),
    )
    days: dict[str, set[date]] = {}
    for logged_at, stretch in rows:
        day = study_day(datetime.fromisoformat(logged_at), rollover, zone)
        for word in json.loads(stretch):
            days.setdefault(word, set()).add(day)
    return {word: len(d) for word, d in days.items()}


def stretch_readings(
    conn: sqlite3.Connection, since: datetime, language: Code = "th"
) -> list[tuple[datetime, list[str]]]:
    """When each text read to the end since `since` was read (naive UTC, the engine's clock), with its
    stretch words as deck entries. A text left before the end isn't counted: what was met is unknown."""
    rows = conn.execute(
        """SELECT r.logged_at, x.stretch FROM readings r
           JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND r.logged_at >= ? AND x.language = ? ORDER BY r.logged_at""",
        (since.isoformat(), language),
    )
    return [(datetime.fromisoformat(logged_at), json.loads(stretch)) for logged_at, stretch in rows]


def finished_readings(
    conn: sqlite3.Connection, since: datetime, language: Code = "th"
) -> list[tuple[datetime, tuple[str, ...], tuple[str, ...], dict[str, str]]]:
    """Each text read to the end since `since`, oldest first: when (naive UTC, the engine's clock),
    its lines as stored, the words tapped or marked in it, and its glosses (met.py): its own, the
    meanings asked for its words included (`own_glosses`), as the reader showed them."""
    rows = conn.execute(
        """SELECT r.logged_at, x.lines, r.words_glossed, r.words_flagged, x.glosses, x.meanings FROM readings r
           JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND r.logged_at >= ? AND x.language = ? ORDER BY r.logged_at""",
        (since.isoformat(), language),
    )
    return [
        (
            datetime.fromisoformat(logged_at),
            tuple(ln["text"] for ln in json.loads(lines)),
            (*json.loads(glossed), *json.loads(flagged)),
            own_glosses(json.loads(glosses), json.loads(meanings)),
        )
        for logged_at, lines, glossed, flagged, glosses, meanings in rows
    ]


def practiced_since(conn: sqlite3.Connection, since: datetime, language: Code = "th") -> set[str]:
    """The words that were a stretch word in a text read at or after `since` (the start of the
    study day), so the next text can leave them for later (stretch.py, `today`)."""
    rows = conn.execute(
        """SELECT x.stretch FROM readings r
           JOIN texts x ON x.id = r.text_id WHERE r.logged_at >= ? AND x.language = ?""",
        (since.isoformat(), language),
    )
    return {word for (stretch,) in rows for word in json.loads(stretch)}


@dataclass(frozen=True)
class PastText:
    id: int
    topic: str
    title: str
    rating: str | None
    read_at: datetime
    coverage: float
    form: Form = "dialogue"
    episode: int = 0  # a story episode's number, else 0
    title_english: str = ""  # empty for a text from before it was written


def past_texts(
    conn: sqlite3.Connection, limit: int, language: Code = "th", story_id: int | None = None
) -> list[PastText]:
    """Texts in this language read to the end, most recent first; with `story_id`, that story's
    episodes, first to last. A story episode's topic is the story's name."""
    where, order = "x.language = ?", "r.id DESC"
    args: list[Any] = [language]
    if story_id is not None:
        where, order, args = "x.story_id = ?", "x.episode, r.id", [story_id]
    rows = conn.execute(
        f"""SELECT x.id, COALESCE(NULLIF(s.title, ''), t.name), x.title, r.rating, r.logged_at,
                   x.coverage, x.form, x.episode, x.title_english
            FROM readings r JOIN texts x ON x.id = r.text_id JOIN topics t ON t.id = x.topic_id
            LEFT JOIN stories s ON s.id = x.story_id
            WHERE r.finished = 1 AND {where} ORDER BY {order} LIMIT ?""",
        (*args, limit),
    )
    return [
        PastText(
            i, topic, title, rating, datetime.fromisoformat(at), coverage, form, episode, english
        )
        for i, topic, title, rating, at, coverage, form, episode, english in rows
    ]


def previous_check(
    conn: sqlite3.Connection, language: Code, since: datetime
) -> tuple[int, int, float] | None:
    """The check after reading (answers right, answers asked, and the floor its text was written
    at) of the language's most recent reading that had one, logged at or after `since`; None if
    there isn't one. Read before the reading being logged is added, so it's the text before."""
    row = conn.execute(
        """SELECT r.check_right, r.check_asked, x.floor FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.check_asked > 0 AND r.logged_at >= ? AND x.language = ? ORDER BY r.id DESC LIMIT 1""",
        (since.isoformat(), language),
    ).fetchone()
    return (row[0], row[1], row[2]) if row else None


def log_listen(
    conn: sqlite3.Connection,
    text_id: int,
    now: datetime,
    key: str | None = None,
    seconds: int | None = None,
) -> bool:
    """Counts a text read to the end as heard again. False for a text that was never read to the
    end (there's nothing to hear again), and nothing is kept. `key` is the app's id for this listen:
    one already counted under it isn't counted again (the app sends a listen it held while offline
    until it hears it arrived, so the same one can come twice)."""
    if (
        conn.execute(
            "SELECT 1 FROM readings WHERE text_id = ? AND finished = 1", (text_id,)
        ).fetchone()
        is None
    ):
        return False
    if key and conn.execute("SELECT 1 FROM listens WHERE key = ?", (key,)).fetchone() is not None:
        return True
    with conn:
        conn.execute(
            "INSERT INTO listens (text_id, listened_at, key, seconds) VALUES (?, ?, ?, ?)",
            (text_id, now.isoformat(), key or None, seconds),
        )
    return True


# ==== Marked words ====


@dataclass(frozen=True)
class MarkedWord:
    word: str
    times: int  # readings it was marked in since it was last cleared
    last_marked: datetime
    glosses: dict[str, str]  # the glosses of the last text it was marked in (`own_glosses`)


def marked_words(conn: sqlite3.Connection, language: Code = "th") -> list[MarkedWord]:
    """Every word marked unknown in a reading in this language and not cleared since, most
    recently marked first."""
    cleared = {
        word: datetime.fromisoformat(at)
        for word, at in conn.execute(
            "SELECT word, MAX(cleared_at) FROM cleared_words WHERE language IN (?, '') GROUP BY word",
            (language,),
        )
    }
    rows = conn.execute(
        """SELECT r.logged_at, r.words_flagged, x.glosses, x.meanings FROM readings r
           JOIN texts x ON x.id = r.text_id WHERE x.language = ? ORDER BY r.id""",
        (language,),
    )
    found: dict[str, MarkedWord] = {}
    for logged_at, flagged, glosses, meanings in rows:
        at = datetime.fromisoformat(logged_at)
        for word in json.loads(flagged):
            if word in cleared and at <= cleared[word]:
                continue
            times = found[word].times + 1 if word in found else 1
            found[word] = MarkedWord(
                word, times, at, own_glosses(json.loads(glosses), json.loads(meanings))
            )
    return sorted(found.values(), key=lambda w: w.last_marked, reverse=True)


def clear_word(conn: sqlite3.Connection, word: str, language: Code, now: datetime) -> None:
    """Takes a word off a language's marked list until it's marked again."""
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO cleared_words (word, language, cleared_at) VALUES (?, ?, ?)",
            (word, language, now.isoformat()),
        )


# ==== Difficulty ====


# v2: the range moved down on 12 November 2026 (95% was the old lowest target). The coverage target
# is now one of three (difficulty.py), saved as v3. A floor saved as v2, at any level, is read as
# Easier (96% or more) or Standard: Harder is only ever a deliberate choice, so an old 92% default
# doesn't turn into it.
_DIFFICULTY_KEY = "difficulty_v3"
_OLD_DIFFICULTY_KEY = "difficulty_v2"


def load_difficulty(conn: sqlite3.Connection, language: Code = "th") -> Difficulty:
    """Each language has its own text difficulty, chosen in Settings and stepped easier by a poor
    check after reading."""
    raw = _get_meta(conn, _per_language(_DIFFICULTY_KEY, language))
    if raw:
        saved = json.loads(raw)
        saved["floor"] = nearest_floor(saved.get("floor", STANDARD_FLOOR))
        # Saved with a practice word count before 22 December 2026 (generator.PRACTICE_WORDS now).
        saved.pop("stretch", None)
        return Difficulty(**saved)
    old = _get_meta(conn, _per_language(_OLD_DIFFICULTY_KEY, language))
    if not old:
        return Difficulty()
    saved = json.loads(old)
    saved["floor"] = EASIER_FLOOR if saved.get("floor", STANDARD_FLOOR) >= 0.96 else STANDARD_FLOOR
    saved.pop("stretch", None)
    return Difficulty(**saved)


def save_difficulty(
    conn: sqlite3.Connection, difficulty: Difficulty, language: Code = "th"
) -> None:
    with conn:
        _set_meta(conn, _per_language(_DIFFICULTY_KEY, language), json.dumps(difficulty.__dict__))


# ==== Grammar ====

GrammarState = Literal["practice", "avoid", "normal"]


def load_grammar(conn: sqlite3.Connection) -> dict[str, GrammarState]:
    """The owner's grammar choices for every language, by point id. A point that isn't listed is
    not set: allowed a little, and never worked in on purpose (docs/read-and-listen/architecture.md,
    Grammar). Before 12 November 2026 normal ("Know it") wasn't stored either, so a point the owner
    set to it then reads as not set. A point the catalog marks `known` reads as Know it until the
    owner chooses otherwise, and a point with a grammar card in a course language follows its card
    (`from_cards`) once that card has been started."""
    defaults: dict[str, GrammarState] = {p.id: "normal" for p in grammar.POINTS.values() if p.known}
    chosen = _chosen_grammar(conn)
    return {**defaults, **from_cards(conn, chosen), **chosen}


def card_grammar(conn: sqlite3.Connection) -> dict[str, GrammarCardStage]:
    """How far each course language's grammar cards have come, by point id, as the deck was last
    read (collection.read_grammar_cards)."""
    raw = _get_meta(conn, "grammar_cards")
    return json.loads(raw) if raw else {}


def from_cards(
    conn: sqlite3.Connection, chosen: Mapping[str, GrammarState] | None = None
) -> dict[str, GrammarState]:
    """What the grammar cards say of their points, so the owner never has to: a settled card is
    Know it, and one being learned is practiced, the earliest in the course first, as many as
    `grammar.MAX_PRACTICE` leaves beside the points the owner practices by hand (the rest stay not
    set). A card not started yet says nothing: the point stays not set, or as the catalog has it."""
    chosen = _chosen_grammar(conn) if chosen is None else chosen
    stages = {pid: s for pid, s in card_grammar(conn).items() if pid in grammar.POINTS}
    out: dict[str, GrammarState] = {pid: "normal" for pid, s in stages.items() if s == "settled"}
    learning = sorted(
        (pid for pid, s in stages.items() if s == "learning" and pid not in chosen),
        key=lambda pid: grammar.POINTS[pid].level,
    )
    for pid in learning:
        language = grammar.POINTS[pid].language
        practiced = [
            p
            for p, state in {**chosen, **out}.items()
            if state == "practice"
            and p in grammar.POINTS
            and grammar.POINTS[p].language == language
        ]
        if len(practiced) < grammar.MAX_PRACTICE:
            out[pid] = "practice"
    return out


def follows_cards(conn: sqlite3.Connection, language: Code) -> bool:
    """Whether the language's grammar follows its grammar cards: it has a course and the deck has
    at least one. Rotation and the dial's suggestion then leave its points to the cards."""
    return any(pid.startswith(f"{language}.") for pid in card_grammar(conn))


def save_card_grammar(
    conn: sqlite3.Connection, language: Code, stages: Mapping[str, GrammarCardStage]
) -> None:
    """Keeps the language's grammar cards' stages, as just read, in place of the last. A choice the
    owner made for one of its points lapses once that point's card has been started: from then on
    only the card decides (the owner, 25 December 2026). A choice used to hold until the card moved
    on, so a point still being learned read as Know it for weeks after one tap in the reader."""
    kept = {p: s for p, s in card_grammar(conn).items() if not p.startswith(f"{language}.")}
    chosen = _chosen_grammar(conn)
    lapsed = [
        pid for pid in chosen if pid.startswith(f"{language}.") and stages.get(pid, "new") != "new"
    ]
    for pid in lapsed:
        chosen.pop(pid)
    with conn:
        _set_meta(conn, "grammar_cards", json.dumps({**kept, **stages}))
        if lapsed:
            _set_meta(conn, "grammar", json.dumps(chosen))
    if lapsed:
        log.info("Grammar cards started, so they decide from now on: %s", ", ".join(lapsed))


def _chosen_grammar(conn: sqlite3.Connection) -> dict[str, GrammarState]:
    """The choices the owner made, without the catalog's `known` defaults."""
    raw = _get_meta(conn, "grammar")
    return json.loads(raw) if raw else {}


def default_grammar(conn: sqlite3.Connection) -> frozenset[str]:
    """The points that read as Know it only because the catalog marks them `known`: the owner
    hasn't chosen. They aren't drilled on a schedule until the owner sets them (docs/grammar.md,
    "Case and aspect")."""
    chosen = {**from_cards(conn), **_chosen_grammar(conn)}
    return frozenset(p.id for p in grammar.POINTS.values() if p.known and p.id not in chosen)


def set_grammar(conn: sqlite3.Connection, point_id: str, state: GrammarState) -> None:
    set_grammar_many(conn, {point_id: state})


def set_grammar_many(
    conn: sqlite3.Connection, changes: Mapping[str, GrammarState | None], at: datetime | None = None
) -> None:
    """Several points' choices in one write, so a level that sets ten of them never half applies.
    None takes a point back to not set. A point that starts being practiced is stamped with `at`
    (now when not given), so rotation counts only the texts written since (`practice_since`)."""
    # Only what the owner chose is stored, so a `known` default stays a default (default_grammar).
    merged = load_grammar(conn)
    choices = _chosen_grammar(conn)
    since = practice_since(conn)
    stamp = (at or datetime.now(UTC).replace(tzinfo=None)).isoformat()
    for pid, state in changes.items():
        if state == "practice" and merged.get(pid) != "practice":
            since[pid] = stamp
        elif state != "practice":
            since.pop(pid, None)
        if state is None:
            choices.pop(pid, None)
        else:
            choices[pid] = state
    with conn:
        _set_meta(conn, "grammar", json.dumps(choices))
        _set_meta(conn, "grammar_since", json.dumps(since))


def practice_since(conn: sqlite3.Connection) -> dict[str, str]:
    """When each practiced point last started being practiced (naive UTC, ISO), by point id. A
    point practiced before 25 November 2026 has none, and counts every text that practiced it."""
    raw = _get_meta(conn, "grammar_since")
    return json.loads(raw) if raw else {}


def practiced_reads(
    conn: sqlite3.Connection, point_id: str, since: datetime | None
) -> list[datetime]:
    """When each text written to practice `point_id` (since `since`, when given) was first read to
    the end: one time a text, for rotation's count of texts and study days."""
    rows = conn.execute(
        """SELECT x.created_at, x.grammar, MIN(r.logged_at) FROM texts x
           JOIN readings r ON r.text_id = x.id AND r.finished = 1 GROUP BY x.id"""
    ).fetchall()
    out = []
    for created, raw, read_at in rows:
        if since is not None and datetime.fromisoformat(created) < since:
            continue
        if point_id in json.loads(raw).get("practice", []):
            out.append(datetime.fromisoformat(read_at))
    return out


@dataclass(frozen=True)
class GrammarAnswer:
    """One practice question answered on the phone (`POST /api/grammar/answers`)."""

    point_id: str
    drill_id: str
    kind: str
    correct: bool
    answered_at: str  # as the phone sent it, an ISO time


def add_grammar_answers(conn: sqlite3.Connection, answers: Iterable[GrammarAnswer]) -> int:
    """Keeps the answers the phone sent, once each however often it sends them; how many were new."""
    with conn:
        before = conn.total_changes
        conn.executemany(
            "INSERT OR IGNORE INTO grammar_answers (point_id, drill_id, kind, correct, answered_at)"
            " VALUES (?, ?, ?, ?, ?)",
            [(a.point_id, a.drill_id, a.kind, int(a.correct), a.answered_at) for a in answers],
        )
        return conn.total_changes - before


def recent_grammar_answers(conn: sqlite3.Connection, point_id: str, limit: int) -> list[bool]:
    """Whether each of the point's latest `limit` answers was right, latest first."""
    rows = conn.execute(
        "SELECT correct FROM grammar_answers WHERE point_id = ? ORDER BY answered_at DESC LIMIT ?",
        (point_id, limit),
    ).fetchall()
    return [bool(r[0]) for r in rows]


def written_points(conn: sqlite3.Connection, language: Code | None = None) -> list[grammar.Point]:
    """The points Claude wrote, in the order they were written, for one language or all."""
    rows = conn.execute(
        "SELECT id, language, data FROM written_points"
        + (" WHERE language = ?" if language else "")
        + " ORDER BY created_at, id",
        (language,) if language else (),
    ).fetchall()
    return [grammar.written_point(pid, lang, json.loads(data)) for pid, lang, data in rows]


def register_written_points(conn: sqlite3.Connection) -> None:
    """Puts every point Claude wrote beside the catalog's (`grammar.register`)."""
    for point in written_points(conn):
        grammar.register(point)


def save_written_point(
    conn: sqlite3.Connection, point_id: str, language: Code, data: Mapping[str, Any], now: datetime
) -> grammar.Point:
    """Keeps a point Claude wrote and registers it; returns it."""
    with conn:
        conn.execute(
            "INSERT OR REPLACE INTO written_points (id, language, data, created_at)"
            " VALUES (?, ?, ?, ?)",
            (point_id, language, json.dumps(data, ensure_ascii=False), now.isoformat()),
        )
    point = grammar.written_point(point_id, language, data)
    grammar.register(point)
    return point


def call_count_since(
    conn: sqlite3.Connection, feature: CallFeature, language: str, since: datetime
) -> int:
    """How many calls for `feature` in `language` were kept since `since` (`call_costs`)."""
    row = conn.execute(
        "SELECT COUNT(*) FROM call_costs WHERE feature = ? AND language = ? AND created_at >= ?",
        (feature, language, since.isoformat()),
    ).fetchone()
    return int(row[0])


@dataclass(frozen=True)
class GrammarLesson:
    """A grammar point's lesson as kept (grammar_lessons.py)."""

    point_id: str
    status: str  # writing, ready or failed
    note: str
    examples: list[dict[str, Any]]  # [{line, english, words}]


def get_grammar_lesson(conn: sqlite3.Connection, point_id: str) -> GrammarLesson | None:
    row = conn.execute(
        "SELECT status, note, examples FROM grammar_lessons WHERE point_id = ?", (point_id,)
    ).fetchone()
    return GrammarLesson(point_id, row[0], row[1], json.loads(row[2])) if row else None


def start_grammar_lesson(conn: sqlite3.Connection, point_id: str, now: datetime) -> bool:
    """Marks the lesson writing, keeping any examples it has; False when it already is, so one write
    runs at a time."""
    with conn:
        cur = conn.execute(
            "INSERT INTO grammar_lessons (point_id, status, updated_at) VALUES (?, 'writing', ?)"
            " ON CONFLICT (point_id) DO UPDATE SET status = 'writing', note = '',"
            " updated_at = excluded.updated_at WHERE grammar_lessons.status != 'writing'",
            (point_id, now.isoformat()),
        )
    return cur.rowcount > 0


def save_grammar_lesson(
    conn: sqlite3.Connection, point_id: str, examples: list[dict[str, Any]]
) -> None:
    with conn:
        conn.execute(
            "UPDATE grammar_lessons SET status = 'ready', note = '', examples = ? WHERE point_id = ?",
            (json.dumps(examples, ensure_ascii=False), point_id),
        )


def fail_interrupted_grammar_lessons(conn: sqlite3.Connection, note: str) -> None:
    """A grammar lesson still "writing" when the server starts was cut off by a restart, and
    `start_grammar_lesson` refuses while it says so: it fails as a write does, keeping its examples."""
    with conn:
        conn.execute(
            "UPDATE grammar_lessons SET status = CASE WHEN examples = '[]' THEN 'failed'"
            " ELSE 'ready' END, note = ? WHERE status = 'writing'",
            (note,),
        )


def fail_grammar_lesson(conn: sqlite3.Connection, point_id: str, note: str) -> None:
    """A failed write: the examples it had are kept, so a lesson that was ready stays usable."""
    with conn:
        conn.execute(
            "UPDATE grammar_lessons SET status = CASE WHEN examples = '[]' THEN 'failed'"
            " ELSE 'ready' END, note = ? WHERE point_id = ?",
            (note, point_id),
        )


@dataclass(frozen=True)
class Rotation:
    """An automatic swap of a practiced point (rotation.py; the grammar_rotations table)."""

    id: int
    language: Code
    graduated: str
    started: str  # "" when no point was left to start
    started_was: str  # "", "avoid" or "normal": what `started` was before
    at: datetime
    texts: int
    days: int
    drill_right: int
    drill_asked: int
    state: str  # new, dismissed or undone


_ROTATION_COLUMNS = "id, language, graduated, started, started_was, at, texts, days, drill_right, drill_asked, state"


def _rotation(row: tuple[Any, ...]) -> Rotation:
    rid, language, graduated, started, was, at, texts, days, right, asked, state = row
    return Rotation(
        rid,
        language,
        graduated,
        started,
        was,
        datetime.fromisoformat(at),
        texts,
        days,
        right,
        asked,
        state,
    )


def add_rotation(conn: sqlite3.Connection, rotation: Rotation) -> int:
    with conn:
        cur = conn.execute(
            "INSERT INTO grammar_rotations (language, graduated, started, started_was, at, texts,"
            " days, drill_right, drill_asked, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                rotation.language,
                rotation.graduated,
                rotation.started,
                rotation.started_was,
                rotation.at.isoformat(),
                rotation.texts,
                rotation.days,
                rotation.drill_right,
                rotation.drill_asked,
                rotation.state,
            ),
        )
    return int(cur.lastrowid or 0)


def new_rotations(conn: sqlite3.Connection, language: Code) -> list[Rotation]:
    """The language's swaps the owner hasn't closed or taken back yet, oldest first."""
    rows = conn.execute(
        f"SELECT {_ROTATION_COLUMNS} FROM grammar_rotations WHERE language = ? AND state = 'new'"
        " ORDER BY id",
        (language,),
    ).fetchall()
    return [_rotation(r) for r in rows]


def get_rotation(conn: sqlite3.Connection, rotation_id: int) -> Rotation | None:
    row = conn.execute(
        f"SELECT {_ROTATION_COLUMNS} FROM grammar_rotations WHERE id = ?", (rotation_id,)
    ).fetchone()
    return _rotation(row) if row else None


def open_rotation(conn: sqlite3.Connection, language: Code) -> Rotation | None:
    """The language's latest swap that started nothing because no point was left, still standing
    (not undone), if its slot hasn't been filled since."""
    row = conn.execute(
        f"SELECT {_ROTATION_COLUMNS} FROM grammar_rotations WHERE language = ? AND started = ''"
        " AND state != 'undone' ORDER BY id DESC LIMIT 1",
        (language,),
    ).fetchone()
    return _rotation(row) if row else None


def fill_rotation(
    conn: sqlite3.Connection, rotation_id: int, started: str, started_was: str
) -> None:
    """Records the point started in a swap's empty slot, and shows its notice again."""
    with conn:
        conn.execute(
            "UPDATE grammar_rotations SET started = ?, started_was = ?, state = 'new' WHERE id = ?",
            (started, started_was, rotation_id),
        )


def set_rotation_state(conn: sqlite3.Connection, rotation_id: int, state: str) -> None:
    with conn:
        conn.execute("UPDATE grammar_rotations SET state = ? WHERE id = ?", (state, rotation_id))


def finished_texts(conn: sqlite3.Connection, language: Code) -> list[tuple[StoredText, datetime]]:
    """Every text in this language read to the end, each with when it was last read."""
    rows = conn.execute(
        """SELECT r.text_id, MAX(r.logged_at) FROM readings r JOIN texts x ON x.id = r.text_id
           WHERE r.finished = 1 AND x.language = ? GROUP BY r.text_id""",
        (language,),
    ).fetchall()
    out = []
    for text_id, at in rows:
        text = get_text(conn, text_id)
        if text is not None:
            out.append((text, datetime.fromisoformat(at)))
    return out


def grammar_offered(conn: sqlite3.Connection, language: Code) -> dict[str, datetime]:
    """For each grammar point a text in this language was asked to work in for review, when the
    latest such text was written, read or not."""
    rows = conn.execute(
        "SELECT created_at, grammar FROM texts WHERE language = ?", (language,)
    ).fetchall()
    out: dict[str, datetime] = {}
    for created, raw in rows:
        at = datetime.fromisoformat(created)
        for pid in json.loads(raw).get("review", []):
            if pid not in out or at > out[pid]:
                out[pid] = at
    return out


# ==== Settings ====


def load_settings(conn: sqlite3.Connection) -> Settings:
    raw = _get_meta(conn, "settings")
    saved = json.loads(raw) if raw else {}
    # Only known keys, so a setting removed later doesn't break loading.
    settings = Settings(**{k: v for k, v in saved.items() if k in Settings.__dataclass_fields__})
    # Voices were chosen for speakers A and B before they were chosen by gender; those choices
    # aren't carried over, as nothing says which gender a chosen voice is.
    slots: frozenset[str] = frozenset(VOICE_SLOTS)
    voices: dict[str, dict[str, str]] = {}
    for code, chosen in settings.voices.items():
        kept = {slot: name for slot, name in chosen.items() if slot in slots}
        if kept:
            voices[code] = kept
    # A hidden language chosen before it was hidden is read as Thai, so the app never gets it.
    language = "th" if settings.language in HIDDEN_LANGUAGES else settings.language
    presets = {c: f for c, raw in settings.cast.items() if (f := clean_presets(raw))}
    return replace(settings, voices=voices, cast=presets, language=language)


def save_settings(conn: sqlite3.Connection, settings: Settings) -> None:
    with conn:
        _set_meta(conn, "settings", json.dumps(settings.__dict__))


# The rotating languages picked for one study day's reading tasks (read_plan.py), kept so the day's
# list doesn't change as texts are read.
_READ_PLAN_KEY = "read_plan"


def load_read_plan(conn: sqlite3.Connection) -> tuple[datetime | None, list[str]]:
    """The study day (when it began, naive UTC) the picks were made for, and the picks."""
    raw = _get_meta(conn, _READ_PLAN_KEY)
    if not raw:
        return None, []
    saved = json.loads(raw)
    return datetime.fromisoformat(saved["day"]), list(saved["rotating"])


def save_read_plan(conn: sqlite3.Connection, day_start: datetime, rotating: list[str]) -> None:
    with conn:
        _set_meta(
            conn,
            _READ_PLAN_KEY,
            json.dumps({"day": day_start.isoformat(), "rotating": rotating}),
        )


# Set once the texts waiting to be read when word timings came in have been re-recorded with them
# (Engine.time_waiting_texts).
_WAITING_TIMED_KEY = "waiting_texts_timed"


def waiting_texts_timed(conn: sqlite3.Connection) -> bool:
    return _get_meta(conn, _WAITING_TIMED_KEY) is not None


def mark_waiting_texts_timed(conn: sqlite3.Connection) -> None:
    with conn:
        _set_meta(conn, _WAITING_TIMED_KEY, "1")


# Set once the slow recordings made at the old, faster slow rate (0.8) have been dropped, so each is
# made again at `tts.SLOW_RATE` the next time its line is played slowly (Engine.drop_old_slow_audio).
_SLOW_RATE_KEY = "slow_rate_0.65"


def slow_audio_current(conn: sqlite3.Connection) -> bool:
    return _get_meta(conn, _SLOW_RATE_KEY) is not None


def mark_slow_audio_current(conn: sqlite3.Connection) -> None:
    with conn:
        _set_meta(conn, _SLOW_RATE_KEY, "1")


def _get_meta(conn: sqlite3.Connection, key: str) -> str | None:
    row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row[0] if row else None


def _set_meta(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (key, value))


# ==== Grammar drills ====


@dataclass(frozen=True)
class StoredGap:
    id: int
    point_id: str
    before: str
    answer: str
    after: str
    english: str
    wrong: tuple[str, ...]
    hint: str


def save_drill_batch(
    conn: sqlite3.Connection,
    point_id: str,
    language: Code,
    questions: list[Any],
    asked: int,
    now: datetime,
    cost_usd: float,
) -> None:
    """A batch Claude wrote for a point: its cost, and the questions that passed (drills.GapQuestion)."""
    with conn:
        batch = conn.execute(
            "INSERT INTO drill_batches (point_id, language, asked, kept, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (point_id, language, asked, len(questions), now.isoformat(), cost_usd),
        ).lastrowid
        conn.executemany(
            "INSERT INTO drill_questions"
            " (batch_id, point_id, before, answer, after, english, wrong, hint)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    batch,
                    point_id,
                    q.before,
                    q.answer,
                    q.after,
                    q.english,
                    json.dumps(list(q.wrong), ensure_ascii=False),
                    q.hint,
                )
                for q in questions
            ],
        )


def drill_stock(conn: sqlite3.Connection, point_id: str) -> int:
    return int(
        conn.execute(
            "SELECT COUNT(*) FROM drill_questions WHERE point_id = ?", (point_id,)
        ).fetchone()[0]
    )


def drill_batches_since(conn: sqlite3.Connection, point_id: str, since: datetime) -> int:
    return int(
        conn.execute(
            "SELECT COUNT(*) FROM drill_batches WHERE point_id = ? AND created_at >= ?",
            (point_id, since.isoformat()),
        ).fetchone()[0]
    )


def take_drill_questions(
    conn: sqlite3.Connection, point_id: str, count: int, now: datetime
) -> list[StoredGap]:
    """Up to `count` of a point's questions, never served or served longest ago first, marked
    served now, so a drill after it gets the next ones."""
    rows = conn.execute(
        "SELECT id, point_id, before, answer, after, english, wrong, hint FROM drill_questions"
        " WHERE point_id = ? ORDER BY served_at IS NOT NULL, served_at, id LIMIT ?",
        (point_id, count),
    ).fetchall()
    with conn:
        conn.executemany(
            "UPDATE drill_questions SET served_at = ? WHERE id = ?",
            [(now.isoformat(), r[0]) for r in rows],
        )
    return [
        StoredGap(r[0], r[1], r[2], r[3], r[4], r[5], tuple(json.loads(r[6])), r[7]) for r in rows
    ]


def drill_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with drill questions written since `since`: how many batches, and their cost."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM drill_batches WHERE created_at >= ?"
            " GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (since.isoformat(),),
        )
    }


# ==== A unit's Listening and Replying cards ====


@dataclass(frozen=True)
class UnitCardSet:
    items: list[dict[str, Any]] | None
    tries: int
    tried_at: datetime | None


def unit_card_set(
    conn: sqlite3.Connection, language: str, unit: str, kind: str
) -> UnitCardSet | None:
    """What a unit's card asks (unit_cards.py), or None before any try."""
    row = conn.execute(
        "SELECT items, tries, tried_at FROM unit_card_sets"
        " WHERE language = ? AND unit = ? AND kind = ?",
        (language, unit, kind),
    ).fetchone()
    if row is None:
        return None
    return UnitCardSet(
        json.loads(row[0]) if row[0] is not None else None,
        int(row[1]),
        datetime.fromisoformat(row[2]) if row[2] else None,
    )


def save_unit_card_set(
    conn: sqlite3.Connection,
    language: str,
    unit: str,
    kind: str,
    items: list[dict[str, Any]] | None,
    now: datetime,
) -> None:
    """One try at a unit's set: what it kept (None for too few), counted as a try."""
    with conn:
        conn.execute(
            "INSERT INTO unit_card_sets (language, unit, kind, items, tries, tried_at)"
            " VALUES (?, ?, ?, ?, 1, ?)"
            " ON CONFLICT (language, unit, kind) DO UPDATE SET"
            " items = COALESCE(excluded.items, unit_card_sets.items),"
            " tries = unit_card_sets.tries + 1, tried_at = excluded.tried_at",
            (
                language,
                unit,
                kind,
                json.dumps(items, ensure_ascii=False) if items is not None else None,
                now.isoformat(),
            ),
        )


# ==== Sentences ====


@dataclass(frozen=True)
class StoredSentence:
    id: int
    word: str
    sentence: str
    english: str


def save_sentence_batch(
    conn: sqlite3.Connection,
    language: Code,
    sentences: list[Any],
    asked: int,
    now: datetime,
    cost_usd: float,
) -> None:
    """A batch Claude wrote for a language: its cost, and the sentences that passed
    (sentences.Sentence)."""
    with conn:
        batch = conn.execute(
            "INSERT INTO sentence_batches (language, asked, kept, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?)",
            (language, asked, len(sentences), now.isoformat(), cost_usd),
        ).lastrowid
        conn.executemany(
            "INSERT INTO sentences (batch_id, language, note_id, word, sentence, english)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            [(batch, language, x.note_id, x.word, x.sentence, x.english) for x in sentences],
        )


def sentence_stock(conn: sqlite3.Connection, language: Code) -> dict[str, int]:
    """How many sentences each word of the language has."""
    return {
        word: int(count)
        for word, count in conn.execute(
            "SELECT word, COUNT(*) FROM sentences WHERE language = ? GROUP BY word", (language,)
        )
    }


def sentence_batches_since(conn: sqlite3.Connection, language: Code, since: datetime) -> int:
    return int(
        conn.execute(
            "SELECT COUNT(*) FROM sentence_batches WHERE language = ? AND created_at >= ?",
            (language, since.isoformat()),
        ).fetchone()[0]
    )


def take_sentences(
    conn: sqlite3.Connection, language: Code, words: list[str], count: int, now: datetime
) -> list[StoredSentence]:
    """Up to `count` sentences, at most one a word, in the order of `words`: each word's never served
    or served longest ago, marked served now, so the next round gets the word's other one."""
    out: list[StoredSentence] = []
    for word in words:
        if len(out) >= count:
            break
        row = conn.execute(
            "SELECT id, word, sentence, english FROM sentences WHERE language = ? AND word = ?"
            " ORDER BY served_at IS NOT NULL, served_at, id LIMIT 1",
            (language, word),
        ).fetchone()
        if row is not None:
            out.append(StoredSentence(row[0], row[1], row[2], row[3]))
    with conn:
        conn.executemany(
            "UPDATE sentences SET served_at = ? WHERE id = ?",
            [(now.isoformat(), x.id) for x in out],
        )
    return out


def sentence_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with sentences written since `since`: how many batches, and their cost."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM sentence_batches WHERE created_at >= ?"
            " GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (since.isoformat(),),
        )
    }


# ==== The vocabulary check ====


def save_vocab_batch(
    conn: sqlite3.Connection,
    language: Code,
    items: list[Any],
    asked: int,
    now: datetime,
    cost_usd: float,
) -> None:
    """A batch Claude glossed for a language: its cost, and the words that passed
    (vocab_check.VocabItem)."""
    with conn:
        batch = conn.execute(
            "INSERT INTO vocab_batches (language, asked, kept, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?)",
            (language, asked, len(items), now.isoformat(), cost_usd),
        ).lastrowid
        conn.executemany(
            "INSERT OR REPLACE INTO vocab_items (language, lemma, rank, meaning, wrong, batch_id)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            [
                (
                    language,
                    i.lemma,
                    i.rank,
                    i.meaning,
                    json.dumps(list(i.wrong), ensure_ascii=False),
                    batch,
                )
                for i in items
            ],
        )


def vocab_items(conn: sqlite3.Connection, language: Code) -> list[tuple[str, int, str, list[str]]]:
    """A language's glossed words as (lemma, rank, meaning, wrong choices), most common first."""
    return [
        (lemma, rank, meaning, json.loads(wrong))
        for lemma, rank, meaning, wrong in conn.execute(
            "SELECT lemma, rank, meaning, wrong FROM vocab_items WHERE language = ? ORDER BY rank",
            (language,),
        )
    ]


def save_meaning_batch(
    conn: sqlite3.Connection,
    language: Code,
    meanings: dict[str, str],
    now: datetime,
    cost_usd: float,
    texts: dict[int, dict[str, str]] | None = None,
    counts: tuple[int, int] | None = None,
    registers: dict[int, dict[str, str]] | None = None,
    sentences: dict[str, dict[str, str]] | None = None,
    lines: dict[int, dict[int, dict[str, str]]] | None = None,
) -> None:
    """A batch of words Claude glossed for a language, as {lower-case word: meaning}, with its cost.
    A word it gave no usable meaning for is kept with an empty one, so it isn't asked again. The
    language keeps the first meaning a word was given, as the fallback for a text or a card's
    sentence with none of its own; an empty one is replaced when a later ask (a tap on the word)
    gets a usable meaning. `texts` is the meanings each text was asked for, by text id,
    added to that text's own (`StoredText.meanings`). `counts` is how many words the call asked about
    and how many it gave a meaning for, when one word was asked for in more than one text.
    `registers` is the registers Claude gave, by text id and word, added to that text's own.
    `sentences` is the meanings each card sentence was asked for, by sentence and word. `lines` is
    the meanings a word has in one line of a text only, by text id, line and word, added to that
    text's own (`StoredText.line_meanings`)."""
    texts = texts or {}
    registers = registers or {}
    with conn:
        for text_id, own in texts.items():
            row = conn.execute("SELECT meanings FROM texts WHERE id = ?", (text_id,)).fetchone()
            if row is None:
                continue
            conn.execute(
                "UPDATE texts SET meanings = ? WHERE id = ?",
                (json.dumps({**json.loads(row[0]), **own}, ensure_ascii=False), text_id),
            )
        for text_id, by_line in (lines or {}).items():
            row = conn.execute(
                "SELECT line_meanings FROM texts WHERE id = ?", (text_id,)
            ).fetchone()
            if row is None:
                continue
            kept = json.loads(row[0])
            for n, own in by_line.items():
                kept[str(n)] = {**kept.get(str(n), {}), **own}
            conn.execute(
                "UPDATE texts SET line_meanings = ? WHERE id = ?",
                (json.dumps(kept, ensure_ascii=False), text_id),
            )
        for text_id, own_registers in registers.items():
            row = conn.execute("SELECT registers FROM texts WHERE id = ?", (text_id,)).fetchone()
            if row is None:
                continue
            conn.execute(
                "UPDATE texts SET registers = ? WHERE id = ?",
                (json.dumps({**json.loads(row[0]), **own_registers}, ensure_ascii=False), text_id),
            )
        batch = conn.execute(
            "INSERT INTO meaning_batches (language, asked, kept, created_at, cost_usd)"
            " VALUES (?, ?, ?, ?, ?)",
            (
                language,
                len(meanings) if counts is None else counts[0],
                sum(1 for m in meanings.values() if m) if counts is None else counts[1],
                now.isoformat(),
                cost_usd,
            ),
        ).lastrowid
        conn.executemany(
            "INSERT INTO word_meanings (language, word, meaning, batch_id) VALUES (?, ?, ?, ?)"
            " ON CONFLICT (language, word) DO UPDATE SET meaning = excluded.meaning,"
            " batch_id = excluded.batch_id"
            " WHERE word_meanings.meaning = '' AND excluded.meaning != ''",
            [(language, word, meaning, batch) for word, meaning in meanings.items()],
        )
        conn.executemany(
            "INSERT OR REPLACE INTO sentence_meanings (language, sentence, word, meaning)"
            " VALUES (?, ?, ?, ?)",
            [
                (language, sentence, word, meaning)
                for sentence, own in (sentences or {}).items()
                for word, meaning in own.items()
            ],
        )


def word_meanings(conn: sqlite3.Connection, language: Code) -> dict[str, str]:
    """Every word of a language that has been asked about, as {lower-case word: meaning}."""
    return dict(
        conn.execute(
            "SELECT word, meaning FROM word_meanings WHERE language = ?", (language,)
        ).fetchall()
    )


def sentence_meanings(
    conn: sqlite3.Connection, language: Code, sentences: list[str]
) -> dict[str, dict[str, str]]:
    """What each of `sentences` (as a card shows it) has been asked, as {sentence: {lower-case word:
    meaning}}; a sentence never asked about is left out."""
    found: dict[str, dict[str, str]] = {}
    for i in range(0, len(sentences), 500):
        chunk = sentences[i : i + 500]
        rows = conn.execute(
            "SELECT sentence, word, meaning FROM sentence_meanings WHERE language = ?"
            f" AND sentence IN ({','.join('?' * len(chunk))})",
            (language, *chunk),
        )
        for sentence, word, meaning in rows:
            found.setdefault(sentence, {})[word] = meaning
    return found


def save_word_ipa(
    conn: sqlite3.Connection,
    language: Code,
    ipas: dict[str, str],
    now: datetime,
    cost_usd: float,
) -> None:
    """A batch of IPA Claude wrote for a language, as {lower-case word: ipa}, with its cost (a
    `call_costs` row, also for a call that failed after Claude answered, with no words). A word it
    gave nothing usable for is kept with an empty ipa, so it isn't asked again; a word already kept
    keeps what it has."""
    with conn:
        conn.executemany(
            "INSERT OR IGNORE INTO word_ipa (language, word, ipa, written_at) VALUES (?, ?, ?, ?)",
            [(language, word, ipa, now.isoformat()) for word, ipa in ipas.items()],
        )
    save_call_cost(conn, "ipa", language, now, cost_usd)


def word_ipa(conn: sqlite3.Connection, language: Code) -> dict[str, str]:
    """Every word of a language that has been asked about, as {lower-case word: ipa}; empty for a
    word with none."""
    return dict(
        conn.execute("SELECT word, ipa FROM word_ipa WHERE language = ?", (language,)).fetchall()
    )


def ipa_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with IPA written since `since`: how many calls (failed ones included) and what
    they cost Claude."""
    return _feature_spending(conn, "ipa", since)


def meaning_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with word meanings written since `since`: batches and their cost."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM meaning_batches WHERE created_at >= ?"
            " GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (since.isoformat(),),
        )
    }


def vocab_asked(conn: sqlite3.Connection, language: Code) -> int:
    """How many words Claude has been asked to gloss for a language, passed or not, in batches
    that were kept. A first write that left a band short kept nothing (vocab_check.write_bank), so
    its words count as never asked: they're asked again, and a bank that later gains a band is
    still topped up. A batch was kept when it kept a word, or when the bank already had words (a
    top-up keeps what passes, even nothing)."""
    row = conn.execute(
        """SELECT SUM(asked) FROM vocab_batches b WHERE language = ? AND (kept > 0 OR EXISTS
               (SELECT 1 FROM vocab_items i WHERE i.language = b.language AND i.batch_id < b.id))""",
        (language,),
    ).fetchone()
    return int(row[0] or 0)


def vocab_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with vocabulary check words written since `since`: batches and their cost."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM vocab_batches WHERE created_at >= ?"
            " GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (since.isoformat(),),
        )
    }


# ==== The note queue ====


@dataclass(frozen=True)
class QueuedHeard:
    """Where a queued word was heard: the note's Source as the app wrote it (the line with the word
    in bold, its translation, where it's from), and the text and line a clip of it can be cut from
    (`/api/texts/{text_id}/lines/{line}/clip`), both None for a line with no clip (a video's)."""

    source: str
    text_id: int | None = None
    line: int | None = None
    # The note's tag for where it was heard (source::<show>), empty when there's none.
    tag: str = ""


def _heard_json(heard: QueuedHeard | None) -> str:
    if heard is None:
        return ""
    return json.dumps(
        {"source": heard.source, "text_id": heard.text_id, "line": heard.line, "tag": heard.tag}
    )


def _heard_of(raw: str) -> QueuedHeard | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("source"), str):
        return None
    text_id, line = data.get("text_id"), data.get("line")
    clip = isinstance(text_id, int) and isinstance(line, int)
    tag = data.get("tag")
    return QueuedHeard(
        data["source"],
        text_id if clip else None,
        line if clip else None,
        tag if isinstance(tag, str) else "",
    )


@dataclass(frozen=True)
class QueuedWaniKani:
    """A word handed off from WaniKani: its subject id, which tags the saved note (`wanikani::<id>`), and
    the fields WaniKani already gives (its meaning, reading, example sentences and recording), which win
    over Claude's when the word is filled in."""

    subject_id: int
    given: dict[str, str] = field(default_factory=dict)


def _wanikani_json(wanikani: QueuedWaniKani | None) -> str:
    if wanikani is None:
        return ""
    return json.dumps(
        {"subject_id": wanikani.subject_id, "given": wanikani.given}, ensure_ascii=False
    )


def _wanikani_of(raw: str) -> QueuedWaniKani | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("subject_id"), int):
        return None
    given = data.get("given")
    return QueuedWaniKani(
        data["subject_id"],
        {k: v for k, v in given.items() if isinstance(k, str) and isinstance(v, str)}
        if isinstance(given, dict)
        else {},
    )


@dataclass(frozen=True)
class QueuedNote:
    id: int
    language: Code
    deck: str
    entry: str
    meaning: str  # the owner's own, empty when they left it to Claude
    state: str  # "waiting", "ready" or "failed"
    fields: dict[str, str]  # what Claude wrote and passed the checks, by Anki field name
    error: str
    attempts: int
    tried_at: datetime | None
    # How the entry is really written, when it was typed some other way, else empty; and the other
    # words it could be, as {"spelling", "meaning"} (note_queue.Spelled).
    spelling: str = ""
    alternatives: list[dict[str, str]] = field(default_factory=list)
    # Whose words the Context sentence is written as (speaker.py), or None when the learner hasn't
    # said; stored as "" then. A row from before every language followed it says "male".
    learner: Gender | None = None
    # Where it was heard, for a word added from a text; None for one typed in.
    heard: QueuedHeard | None = None
    # Which sentence-frame slot a noun or verb fits (note_queue.CATEGORIES), or "none"; empty when Claude didn't say.
    category: str = ""
    # A Russian or Polish verb's aspect ("perfective" or "imperfective"), which tags the note; empty when Claude didn't say.
    aspect: str = ""
    # A word handed off from WaniKani, else None.
    wanikani: QueuedWaniKani | None = None
    # For a WaniKani word, whether Claude thinks it's worth a card: "word", "kanji" (only as an aid for
    # its kanji: the front card alone) or "no", and why in a sentence; empty for any other word.
    keep: str = ""
    keep_reason: str = ""
    # A failed word whose note passed every check but its romanization (note_queue.romanization_draft):
    # {"fields", "spelling", "alternatives", "category", "aspect", "keep", "keep_reason"}, as a ready
    # word would have them, with the romanization fields as Claude wrote them. It isn't retried by
    # itself: the owner uses it (`accept_draft`), edits it or asks again (`retry_queued`).
    draft: dict[str, Any] | None = None
    # How a noun behaves in English (note_queue.ENGLISH_NOUNS), which tags the note; empty when Claude didn't say.
    english_noun: str = ""


_QUEUE_COLUMNS = (
    "id, language, deck, entry, meaning, state, fields, error, attempts, tried_at, spelling,"
    " alternatives, learner, heard, category, aspect, wanikani, keep, keep_reason, draft,"
    " english_noun"
)


def _queued(row: tuple[Any, ...]) -> QueuedNote:
    return QueuedNote(
        row[0],
        row[1],
        row[2],
        row[3],
        row[4],
        row[5],
        json.loads(row[6]),
        row[7],
        row[8],
        datetime.fromisoformat(row[9]) if row[9] else None,
        row[10],
        json.loads(row[11]),
        "female" if row[12] == "female" else "male" if row[12] == "male" else None,
        _heard_of(row[13]),
        row[14],
        row[15],
        _wanikani_of(row[16]),
        row[17],
        row[18],
        json.loads(row[19]) if row[19] else None,
        row[20],
    )


def add_queued(
    conn: sqlite3.Connection,
    language: Code,
    deck: str,
    entries: list[tuple[str, str]],
    now: datetime,
    learner: Gender | None = None,
    heard: Sequence[QueuedHeard | None] = (),
    wanikani: Sequence[QueuedWaniKani | None] = (),
) -> list[int]:
    """Words to be filled in, as (entry, the owner's own meaning or ""), in the order given.
    `learner` is whose words the sentences are written as (speaker.py), `heard` where each was
    heard, entry for entry (shorter, or empty, for words typed in), and `wanikani` the same for words
    handed off from WaniKani.

    A word already in the queue for that deck with the same meaning isn't added again, and its
    row's id is returned: the app sends words it held while offline until it hears they arrived, so
    the same ones can come twice (an answer lost on the way back) and would each be a note to
    review. The same word with another meaning is a row of its own. A WaniKani word that's already
    queued as a typed one takes that row over, so the saved note is still tagged for WaniKani."""
    ids: list[int] = []
    with conn:
        for i, (entry, meaning) in enumerate(entries):
            from_wanikani = wanikani[i] if i < len(wanikani) else None
            there = conn.execute(
                "SELECT id FROM note_queue WHERE language = ? AND deck = ? AND entry = ?"
                " AND meaning = ? ORDER BY id LIMIT 1",
                (language, deck, entry, meaning),
            ).fetchone()
            if there is not None:
                if from_wanikani is not None:
                    conn.execute(
                        "UPDATE note_queue SET wanikani = ? WHERE id = ? AND wanikani = ''",
                        (_wanikani_json(from_wanikani), there[0]),
                    )
                ids.append(there[0])
                continue
            cursor = conn.execute(
                "INSERT INTO note_queue (id, language, deck, entry, meaning, created_at, learner, heard,"
                " wanikani) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    next_id(conn, "note_queue"),
                    language,
                    deck,
                    entry,
                    meaning,
                    now.isoformat(),
                    learner or "",
                    _heard_json(heard[i] if i < len(heard) else None),
                    _wanikani_json(from_wanikani),
                ),
            )
            assert cursor.lastrowid is not None
            ids.append(cursor.lastrowid)
    return ids


def queued_notes(conn: sqlite3.Connection) -> list[QueuedNote]:
    """Every queued word, oldest first."""
    return [
        _queued(row) for row in conn.execute(f"SELECT {_QUEUE_COLUMNS} FROM note_queue ORDER BY id")
    ]


def queued_note(conn: sqlite3.Connection, note_id: int) -> QueuedNote | None:
    row = conn.execute(
        f"SELECT {_QUEUE_COLUMNS} FROM note_queue WHERE id = ?", (note_id,)
    ).fetchone()
    return _queued(row) if row else None


def delete_queued(conn: sqlite3.Connection, note_id: int) -> bool:
    """Takes a word off the queue (saved or removed). What filling it cost moves to `call_costs`,
    dated when it was last tried, so `queue_spending` still counts it."""
    with conn:
        conn.execute(
            "INSERT INTO call_costs (feature, language, created_at, cost_usd)"
            " SELECT 'note_queue', language, tried_at, cost_usd FROM note_queue"
            " WHERE id = ? AND tried_at IS NOT NULL",
            (note_id,),
        )
        return conn.execute("DELETE FROM note_queue WHERE id = ?", (note_id,)).rowcount > 0


def retry_queued(conn: sqlite3.Connection, note_id: int) -> bool:
    """Puts a failed word back to waiting, with its attempts counted afresh (and its draft, if it
    had one, let go: Claude writes the note again)."""
    with conn:
        return (
            conn.execute(
                "UPDATE note_queue SET state = 'waiting', error = '', attempts = 0, draft = ''"
                " WHERE id = ? AND state = 'failed'",
                (note_id,),
            ).rowcount
            > 0
        )


def accept_draft(conn: sqlite3.Connection, note_id: int) -> bool:
    """Makes a failed word's draft its note: the word is ready, with the draft's fields as they are,
    for the owner to review and add like any other. False when the word has no draft (it isn't
    there, was tried again meanwhile, or never had one)."""
    row = conn.execute(
        "SELECT draft FROM note_queue WHERE id = ? AND state = 'failed' AND draft != ''",
        (note_id,),
    ).fetchone()
    if row is None:
        return False
    draft = json.loads(row[0])
    with conn:
        return (
            conn.execute(
                "UPDATE note_queue SET state = 'ready', fields = ?, error = '', draft = '',"
                " spelling = ?, alternatives = ?, category = ?, aspect = ?, keep = ?, keep_reason = ?,"
                " english_noun = ?"
                " WHERE id = ? AND state = 'failed' AND draft != ''",
                (
                    json.dumps(draft["fields"], ensure_ascii=False),
                    draft["spelling"],
                    json.dumps(draft["alternatives"], ensure_ascii=False),
                    draft["category"],
                    draft["aspect"],
                    draft["keep"],
                    draft["keep_reason"],
                    draft.get("english_noun", ""),
                    note_id,
                ),
            ).rowcount
            > 0
        )


def save_queue_result(
    conn: sqlite3.Connection,
    note_id: int,
    language: Code,
    fields: dict[str, str] | None,
    error: str,
    now: datetime,
    cost_usd: float,
    spelling: str = "",
    alternatives: list[dict[str, str]] | None = None,
    category: str = "",
    aspect: str = "",
    keep: str = "",
    keep_reason: str = "",
    draft: dict[str, Any] | None = None,
    english_noun: str = "",
) -> None:
    """What came of one word's turn: its filled fields (ready), or why not (failed, with a `draft` when
    only the romanization was refused). A word still waiting
    or failed only: one the owner removed meanwhile is gone, and a ready one stays as it is. The
    turn's cost is kept either way: in `call_costs` when the word is no longer waiting for it."""
    with conn:
        updated = conn.execute(
            "UPDATE note_queue SET state = ?, fields = ?, error = ?, attempts = attempts + 1,"
            " tried_at = ?, cost_usd = cost_usd + ?, spelling = ?, alternatives = ?, category = ?, aspect = ?,"
            " keep = ?, keep_reason = ?, draft = ?, english_noun = ? WHERE id = ? AND state IN ('waiting', 'failed')",
            (
                "ready" if fields is not None else "failed",
                json.dumps(fields or {}, ensure_ascii=False),
                "" if fields is not None else error,
                now.isoformat(),
                cost_usd,
                spelling,
                json.dumps(alternatives or [], ensure_ascii=False),
                category,
                aspect,
                keep,
                keep_reason,
                json.dumps(draft, ensure_ascii=False) if draft else "",
                english_noun,
                note_id,
            ),
        ).rowcount
        if not updated and cost_usd:
            conn.execute(
                "INSERT INTO call_costs (feature, language, created_at, cost_usd)"
                " VALUES ('note_queue', ?, ?, ?)",
                (language, now.isoformat(), cost_usd),
            )


def queue_spending(conn: sqlite3.Connection, since: datetime) -> dict[Code, tuple[int, float]]:
    """Each language with words filled in since `since`: how many were tried and what they cost,
    words since taken off the queue (saved or removed) included, from `call_costs`."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            """SELECT language, COUNT(*), SUM(cost_usd) FROM (
                   SELECT language, tried_at AS at, cost_usd FROM note_queue WHERE tried_at IS NOT NULL
                   UNION ALL SELECT language, created_at, cost_usd FROM call_costs
                       WHERE feature = 'note_queue'
               ) WHERE at >= ? GROUP BY language ORDER BY SUM(cost_usd) DESC""",
            (since.isoformat(),),
        )
    }


LessonState = Literal["making", "ready", "failed"]
# What a lesson being made is doing, in order: Claude writing it, Azure's voices recording it, the
# clips being joined into one MP3. Only meaningful while the state is "making".
LessonStage = Literal["writing", "recording", "joining"]


@dataclass(frozen=True)
class StoredLesson:
    id: int
    language: Code
    scene: str
    title: str
    plan: dict[str, Any]  # lesson.describe(): title, scene, phrases, dialogue
    state: LessonState
    error: str
    duration_ms: int
    created_at: datetime
    stage: LessonStage
    # Where the learner speaks, (start, end) in milliseconds; None until known (a lesson made before
    # they were kept, not yet listened to).
    pauses: list[tuple[int, int]] | None = None
    # lesson.script_of(): entries and phrase_clips; None for a lesson made before it was kept.
    script: dict[str, Any] | None = None
    # Played to its end at least once (`mark_lesson_heard`).
    heard: bool = False


def _script(raw: str | None) -> dict[str, Any] | None:
    if raw is None:
        return None
    try:
        parsed = json.loads(raw)
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _pauses(raw: str | None) -> list[tuple[int, int]] | None:
    if raw is None:
        return None
    try:
        parsed = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(parsed, list):
        return None
    return [
        (int(p[0]), int(p[1]))
        for p in parsed
        if isinstance(p, list) and len(p) == 2 and all(isinstance(n, int) for n in p)
    ]


def _lesson(row: tuple[Any, ...]) -> StoredLesson:
    (
        id_,
        language,
        scene,
        title,
        plan,
        state,
        error,
        duration_ms,
        created_at,
        stage,
        pauses,
        script,
        heard_at,
    ) = row
    try:
        parsed = json.loads(plan)
    except ValueError:
        parsed = {}
    return StoredLesson(
        id_,
        language,
        scene,
        title,
        parsed if isinstance(parsed, dict) else {},
        state,
        error,
        duration_ms,
        datetime.fromisoformat(created_at),
        stage,
        _pauses(pauses),
        _script(script),
        heard_at is not None,
    )


_LESSON_COLUMNS = (
    "id, language, scene, title, plan, state, error, duration_ms, created_at, stage, pauses, script,"
    " heard_at"
)


def add_lesson(conn: sqlite3.Connection, language: Code, scene: str, now: datetime) -> int:
    """A lesson asked for, not yet written: its id."""
    with conn:
        cur = conn.execute(
            "INSERT INTO lessons (id, language, scene, created_at) VALUES (?, ?, ?, ?)",
            (next_id(conn, "lessons"), language, scene, now.isoformat()),
        )
    assert cur.lastrowid is not None
    return cur.lastrowid


def set_lesson_stage(conn: sqlite3.Connection, lesson_id: int, stage: LessonStage) -> None:
    """Says what a lesson being made is doing now, for the app's list."""
    with conn:
        conn.execute(
            "UPDATE lessons SET stage = ? WHERE id = ? AND state = 'making'", (stage, lesson_id)
        )


def finish_lesson(
    conn: sqlite3.Connection,
    lesson_id: int,
    title: str,
    plan: dict[str, Any],
    duration_ms: int,
    pauses: Sequence[tuple[int, int]] = (),
    script: dict[str, Any] | None = None,
) -> None:
    with conn:
        conn.execute(
            "UPDATE lessons SET state = 'ready', title = ?, plan = ?, duration_ms = ?, error = '',"
            " pauses = ?, script = ? WHERE id = ?",
            (
                title,
                json.dumps(plan, ensure_ascii=False),
                duration_ms,
                json.dumps([list(p) for p in pauses]),
                None if script is None else json.dumps(script, ensure_ascii=False),
                lesson_id,
            ),
        )


def set_lesson_pauses(
    conn: sqlite3.Connection, lesson_id: int, pauses: Sequence[tuple[int, int]]
) -> None:
    """Keeps the pauses found in a lesson made before they were kept."""
    with conn:
        conn.execute(
            "UPDATE lessons SET pauses = ? WHERE id = ? AND pauses IS NULL",
            (json.dumps([list(p) for p in pauses]), lesson_id),
        )


def fail_lesson(conn: sqlite3.Connection, lesson_id: int, error: str) -> None:
    with conn:
        conn.execute(
            "UPDATE lessons SET state = 'failed', error = ? WHERE id = ?", (error, lesson_id)
        )


def get_lesson(conn: sqlite3.Connection, lesson_id: int) -> StoredLesson | None:
    row = conn.execute(
        f"SELECT {_LESSON_COLUMNS} FROM lessons WHERE id = ?", (lesson_id,)
    ).fetchone()
    return _lesson(row) if row else None


def lessons(conn: sqlite3.Connection, language: Code | None = None) -> list[StoredLesson]:
    """Lessons, newest first, of one language or all."""
    rows = conn.execute(
        f"SELECT {_LESSON_COLUMNS} FROM lessons"
        + (" WHERE language = ?" if language else "")
        + " ORDER BY id DESC",
        (language,) if language else (),
    ).fetchall()
    return [_lesson(r) for r in rows]


def mark_lesson_heard(conn: sqlite3.Connection, lesson_id: int, now: datetime) -> bool:
    """Notes that the lesson was played to the end; False when there's no such lesson. Heard again,
    it takes the newer time, so it counts as the lesson heard last. Each time through is kept in
    `heard_media` as listening, so the week it was heard in keeps its time when the lesson is heard
    again or deleted. One said to be heard again sooner than it could be (half its length, at double
    speed) is the phone sending the same time twice."""
    with conn:
        found = conn.execute(
            "SELECT language, duration_ms, heard_at FROM lessons WHERE id = ?", (lesson_id,)
        ).fetchone()
        if found is None:
            return False
        language, duration_ms, before = found
        if before and now - datetime.fromisoformat(before) < timedelta(
            milliseconds=duration_ms / 2
        ):
            return True
        at = now.isoformat()
        conn.execute("UPDATE lessons SET heard_at = ? WHERE id = ?", (at, lesson_id))
        conn.execute(
            "INSERT OR IGNORE INTO heard_media (language, kind, seconds, at, key)"
            " VALUES (?, 'lesson', ?, ?, ?)",
            (language, int(duration_ms) // 1000, at, f"lesson:{lesson_id}:{at}"),
        )
    return True


def heard_lesson_phrases(
    conn: sqlite3.Connection, language: Code, apart_from: int
) -> list[list[tuple[str, str]]]:
    """The phrases (text, English) of each lesson of `language` played to the end, the one heard
    last first, leaving out lesson `apart_from` (the one being made)."""
    rows = conn.execute(
        "SELECT plan FROM lessons WHERE language = ? AND id != ? AND state = 'ready'"
        " AND heard_at IS NOT NULL ORDER BY heard_at DESC, id DESC",
        (language, apart_from),
    ).fetchall()
    found: list[list[tuple[str, str]]] = []
    for (plan,) in rows:
        try:
            phrases = json.loads(plan).get("phrases") or []
        except (ValueError, AttributeError):
            continue
        found.append(
            [
                (p["text"], p["english"])
                for p in phrases
                if isinstance(p, dict) and p.get("text") and p.get("english")
            ]
        )
    return found


def delete_lesson(conn: sqlite3.Connection, lesson_id: int) -> bool:
    with conn:
        # Its own marks go with it; a review's phrases are let go, to be offered again.
        conn.execute("DELETE FROM lesson_marks WHERE lesson_id = ?", (lesson_id,))
        conn.execute("UPDATE lesson_marks SET review_id = NULL WHERE review_id = ?", (lesson_id,))
        return conn.execute("DELETE FROM lessons WHERE id = ?", (lesson_id,)).rowcount > 0


MarkReason = Literal["again", "slow"]


def add_lesson_mark(
    conn: sqlite3.Connection,
    lesson_id: int,
    text: str,
    english: str,
    reason: MarkReason,
    now: datetime,
) -> bool:
    """Notes a phrase of a ready lesson for a review. A phrase already noted for that lesson, and
    not yet reviewed, isn't noted twice. Whether the lesson was there to note it in."""
    with conn:
        if not conn.execute(
            "SELECT 1 FROM lessons WHERE id = ? AND state = 'ready'", (lesson_id,)
        ).fetchone():
            return False
        conn.execute(
            "INSERT INTO lesson_marks (lesson_id, text, english, reason, created_at)"
            " VALUES (?, ?, ?, ?, ?)"
            " ON CONFLICT (lesson_id, text) DO UPDATE SET review_id = NULL, created_at = ?"
            " WHERE review_id IS NOT NULL",
            (lesson_id, text, english, reason, now.isoformat(), now.isoformat()),
        )
    return True


@dataclass(frozen=True)
class OpenMark:
    lesson_id: int
    title: str
    text: str
    english: str


def open_lesson_marks(conn: sqlite3.Connection, language: Code) -> list[OpenMark]:
    """A language's marked phrases not yet in a review, oldest first, one per phrase."""
    rows = conn.execute(
        "SELECT m.lesson_id, l.title, m.text, m.english FROM lesson_marks m"
        " JOIN lessons l ON l.id = m.lesson_id"
        " WHERE l.language = ? AND m.review_id IS NULL ORDER BY m.created_at, m.id",
        (language,),
    ).fetchall()
    seen: set[str] = set()
    marks: list[OpenMark] = []
    for lesson_id, title, text, english in rows:
        if text not in seen:
            seen.add(text)
            marks.append(OpenMark(lesson_id, title or "", text, english))
    return marks


def take_lesson_marks(
    conn: sqlite3.Connection, language: Code, review_id: int, limit: int
) -> list[OpenMark]:
    """The oldest `limit` open marked phrases, given to review `review_id` (with any copies of the
    same phrase from another lesson)."""
    taken = open_lesson_marks(conn, language)[:limit]
    with conn:
        for mark in taken:
            conn.execute(
                "UPDATE lesson_marks SET review_id = ? WHERE review_id IS NULL AND text = ?"
                " AND lesson_id IN (SELECT id FROM lessons WHERE language = ?)",
                (review_id, mark.text, language),
            )
    return taken


def release_lesson_marks(conn: sqlite3.Connection, review_id: int) -> None:
    """A review that couldn't be made lets its phrases go, to be offered again."""
    with conn:
        conn.execute("UPDATE lesson_marks SET review_id = NULL WHERE review_id = ?", (review_id,))


INTERRUPTED = "The server restarted while this lesson was being made. Make it again."


def fail_interrupted_lessons(conn: sqlite3.Connection) -> None:
    """A lesson still "making" when the server starts was cut off by a restart, since nothing
    resumes it. A review's phrases are let go, to be offered again."""
    with conn:
        conn.execute(
            "UPDATE lesson_marks SET review_id = NULL"
            " WHERE review_id IN (SELECT id FROM lessons WHERE state = 'making')"
        )
        conn.execute(
            "UPDATE lessons SET state = 'failed', error = ? WHERE state = 'making'", (INTERRUPTED,)
        )


# ==== Your topics ====


@dataclass(frozen=True)
class GrammarTopic:
    id: int
    language: Code
    title: str
    status: str  # writing | ready | failed
    note: str | None
    lead: str
    explanation: str
    examples: list[dict[str, Any]]  # {line, english, words}
    created_at: datetime


_TOPIC_COLUMNS = "id, language, title, status, note, lead, explanation, examples, created_at"


def _grammar_topic(row: tuple[Any, ...]) -> GrammarTopic:
    return GrammarTopic(
        row[0],
        row[1],
        row[2],
        row[3],
        row[4],
        row[5],
        row[6],
        json.loads(row[7]),
        datetime.fromisoformat(row[8]),
    )


def list_grammar_topics(conn: sqlite3.Connection, language: Code) -> list[GrammarTopic]:
    """The language's pages, newest first."""
    return [
        _grammar_topic(r)
        for r in conn.execute(
            f"SELECT {_TOPIC_COLUMNS} FROM grammar_topics WHERE language = ? ORDER BY id DESC",
            (language,),
        )
    ]


def get_grammar_topic(conn: sqlite3.Connection, topic_id: int) -> GrammarTopic | None:
    row = conn.execute(
        f"SELECT {_TOPIC_COLUMNS} FROM grammar_topics WHERE id = ?", (topic_id,)
    ).fetchone()
    return _grammar_topic(row) if row else None


def find_grammar_topic(conn: sqlite3.Connection, language: Code, title: str) -> GrammarTopic | None:
    row = conn.execute(
        f"SELECT {_TOPIC_COLUMNS} FROM grammar_topics WHERE language = ? AND title_key = ?",
        (language, title.casefold()),
    ).fetchone()
    return _grammar_topic(row) if row else None


def count_grammar_topics(conn: sqlite3.Connection, language: Code) -> int:
    (n,) = conn.execute(
        "SELECT COUNT(*) FROM grammar_topics WHERE language = ?", (language,)
    ).fetchone()
    return int(n)


def add_grammar_topic(
    conn: sqlite3.Connection, language: Code, title: str, now: datetime
) -> GrammarTopic:
    """A new page, status writing. The title is as typed; one title is one page per language."""
    with conn:
        cursor = conn.execute(
            "INSERT INTO grammar_topics (id, language, title, title_key, created_at)"
            " VALUES (?, ?, ?, ?, ?)",
            (next_id(conn, "grammar_topics"), language, title, title.casefold(), now.isoformat()),
        )
    topic = get_grammar_topic(conn, int(cursor.lastrowid or 0))
    assert topic is not None
    return topic


def mark_grammar_topic_writing(conn: sqlite3.Connection, topic_id: int) -> None:
    with conn:
        conn.execute("UPDATE grammar_topics SET status = 'writing' WHERE id = ?", (topic_id,))


def save_grammar_topic_page(
    conn: sqlite3.Connection,
    topic_id: int,
    lead: str | None,
    explanation: str | None,
    examples: list[dict[str, Any]],
) -> None:
    """A write that worked: the examples, and the lead and explanation when it wrote them, status
    ready, the note cleared."""
    with conn:
        if lead is not None and explanation is not None:
            conn.execute(
                "UPDATE grammar_topics SET lead = ?, explanation = ? WHERE id = ?",
                (lead, explanation, topic_id),
            )
        conn.execute(
            "UPDATE grammar_topics SET examples = ?, status = 'ready', note = NULL WHERE id = ?",
            (json.dumps(examples, ensure_ascii=False), topic_id),
        )


def fail_grammar_topic_write(conn: sqlite3.Connection, topic_id: int, note: str) -> None:
    """A write that didn't work: a page with content keeps it and stays ready, one never written
    is failed. Either way the owner is told why."""
    with conn:
        conn.execute(
            "UPDATE grammar_topics SET note = ?,"
            " status = CASE WHEN lead = '' THEN 'failed' ELSE 'ready' END WHERE id = ?",
            (note, topic_id),
        )


def remove_grammar_topic(conn: sqlite3.Connection, topic_id: int) -> None:
    with conn:
        conn.execute("DELETE FROM grammar_topics WHERE id = ?", (topic_id,))


def start_grammar_topic_write(
    conn: sqlite3.Connection, topic_id: int, language: Code, now: datetime
) -> int:
    """Counts a write against the day's cap as it starts; `finish_grammar_topic_write` adds its cost."""
    with conn:
        cursor = conn.execute(
            "INSERT INTO grammar_topic_writes (topic_id, language, created_at) VALUES (?, ?, ?)",
            (topic_id, language, now.isoformat()),
        )
    return int(cursor.lastrowid or 0)


def finish_grammar_topic_write(conn: sqlite3.Connection, write_id: int, cost_usd: float) -> None:
    with conn:
        conn.execute(
            "UPDATE grammar_topic_writes SET cost_usd = ? WHERE id = ?", (cost_usd, write_id)
        )


def grammar_topic_writes_since(conn: sqlite3.Connection, since: datetime) -> int:
    (n,) = conn.execute(
        "SELECT COUNT(*) FROM grammar_topic_writes WHERE created_at >= ?", (since.isoformat(),)
    ).fetchone()
    return int(n)


def grammar_topic_spending(
    conn: sqlite3.Connection, since: datetime
) -> dict[Code, tuple[int, float]]:
    """Each language with pages written since `since`: how many writes (failed ones included) and
    what they cost Claude."""
    return {
        language: (count, cost)
        for language, count, cost in conn.execute(
            "SELECT language, COUNT(*), SUM(cost_usd) FROM grammar_topic_writes"
            " WHERE created_at >= ? GROUP BY language ORDER BY SUM(cost_usd) DESC",
            (since.isoformat(),),
        )
    }


def dismiss_word(conn: sqlite3.Connection, language: Code, word: str, now: datetime) -> None:
    """Keeps `word` out of the language's suggested words from now on (word_suggestions.py).
    Dismissing one again is fine."""
    with conn:
        conn.execute(
            "INSERT OR IGNORE INTO dismissed_words (language, word, dismissed_at) VALUES (?, ?, ?)",
            (language, word, now.isoformat()),
        )


def save_written_words(
    conn: sqlite3.Connection, language: Code, words: Iterable[tuple[str, str]], now: datetime
) -> None:
    """Keeps the words Claude suggested that passed the checks, each with its meaning."""
    with conn:
        conn.executemany(
            "INSERT OR IGNORE INTO written_words (language, word, meaning, created_at)"
            " VALUES (?, ?, ?, ?)",
            [(language, w, m, now.isoformat()) for w, m in words],
        )


def written_words(conn: sqlite3.Connection, language: Code) -> list[tuple[str, str]]:
    """The words Claude suggested for the language, as (word, meaning), the oldest first."""
    return list(
        conn.execute(
            "SELECT word, meaning FROM written_words WHERE language = ? ORDER BY created_at, rowid",
            (language,),
        )
    )


def dismissed_words(conn: sqlite3.Connection, language: Code) -> list[str]:
    """The words dismissed from the language's suggested words, oldest first."""
    return [
        w
        for (w,) in conn.execute(
            "SELECT word FROM dismissed_words WHERE language = ? ORDER BY dismissed_at, word",
            (language,),
        )
    ]
