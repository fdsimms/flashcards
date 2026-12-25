"""Themes to talk about for a cram (cram_themes.py)."""

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import cram_themes, store, word_suggestions
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lesson import MAX_CHARS
from franki_reader.lexicon import lexicon_from
from franki_reader.register import Register
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.speaker import Speaker, learner_of


class PoolIn(BaseModel):
    # The app's own id for the note, handed back with the themes that use it.
    id: str = Field(min_length=1, max_length=80)
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    english: str = Field(min_length=1, max_length=MAX_CHARS)
    kind: cram_themes.Kind


class FrameIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)  # in the language, `_` for the word
    english: str = Field(min_length=1, max_length=MAX_CHARS)  # "I want to go to the _."


class ThemesIn(BaseModel):
    language: Code
    # Words from the learner's deck to build themes from, each with why it is on offer.
    words: list[PoolIn] = Field(min_length=1, max_length=cram_themes.MAX_POOL)
    # What Practice has been missing, as the app words it.
    weak_spots: list[str] = Field(default_factory=list, max_length=cram_themes.MAX_WEAK)
    # Titles of crams already made and themes already on screen.
    avoid: list[str] = Field(default_factory=list, max_length=cram_themes.MAX_AVOID)
    # Questions and lines a little above the learner's level.
    stretch: bool = False
    # What the lesson is for, as the learner named the cram: every theme is an angle on it.
    topic: str = Field(default="", max_length=cram_themes.MAX_TITLE * 2)
    # How casual or formal the questions and lines sound; the Settings default when left out.
    # Named `register_level` because a pydantic model has a `register` of its own (ABCMeta's).
    register_level: Register | None = Field(default=None, alias="register")
    # Thai only: the learner's polite ending, khrap (a man's) or kha (a woman's), the same choice
    # audio lessons use. The lines are the learner's own words, so they are written for their gender.
    particle: Literal["khrap", "kha"] | None = None
    # Speaking about yourself (speaker.py): the learner's own forms, in every language. Left out,
    # not chosen yet, and an older app sends only `particle`.
    speaker: Speaker | None = None
    # What really happened, in the learner's words (the cram's note): the lines and answers keep to it.
    facts: str = Field(default="", max_length=cram_themes.MAX_FACTS)
    # What the learner wants to talk about, in their English: one theme is written from it alone,
    # its `says` the things they said, and `topic` is only background.
    said: str = Field(default="", max_length=cram_themes.MAX_SAID)
    # The sentence frames the learner drills, `_` where a word goes: the lines reuse them where one fits.
    frames: list[FrameIn] = Field(default_factory=list, max_length=cram_themes.MAX_FRAMES)


class LineOut(BaseModel):
    text: str
    english: str


class WordOut(BaseModel):
    word: str  # a word as the note's Entry would start
    english: str


class ExpectOut(BaseModel):
    question: LineOut  # the other person's
    answer: LineOut  # the learner's


class ThemeOut(BaseModel):
    title: str
    why: str  # "" when Claude's reason couldn't be shown
    word_ids: list[str]  # the `id`s of the deck words the theme uses
    # Studied words from the rest of the deck it uses, as text: the app finds their notes by word.
    deck_words: list[WordOut]
    new_words: list[WordOut]
    questions: list[LineOut]  # the questions the learner asks the other person
    expects: list[ExpectOut]  # the other person's likely questions, each with an answer ready
    says: list[LineOut]  # what the learner could say about it, in the first person
    # Words its lines use that the learner doesn't know, with a meaning where one is kept.
    unknown: list[WordOut]


class ThemesOut(BaseModel):
    themes: list[ThemeOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    write_cram_themes = ctx.write_cram_themes

    @routes.post("/api/cram/themes", dependencies=authed)
    async def cram_themes_route(body: ThemesIn) -> ThemesOut:
        """Themes for a lesson, written by Claude from the learner's words (one, from what they said,
        with `said`). Reads the snapshot of
        the deck for the common words it lacks; adds no note, writes no card and grades nothing."""
        if write_cram_themes is None:
            raise HTTPException(503, NO_CLAUDE.replace("check your writing", "suggest themes"))
        if body.language == "en":
            raise HTTPException(
                422, f"Themes aren't made in {LANGUAGES[body.language].name} words yet."
            )
        entries, lexicon = engine.snapshot(body.language)
        wanikani = engine.wanikani_entries(body.language)
        from_texts, common = word_suggestions.suggest(
            engine.conn,
            body.language,
            entries,
            lexicon,
            wanikani,
            engine.meanings(body.language),
        )
        seeds = cram_themes.Seeds(
            pool=tuple(
                cram_themes.PoolWord(
                    w.id, " ".join(w.text.split()), " ".join(w.english.split()), w.kind
                )
                for w in body.words
            ),
            candidates=tuple(
                cram_themes.Candidate(s.word, s.meaning)
                for s in [*from_texts, *common][: cram_themes.MAX_CANDIDATES]
            ),
            weak_spots=tuple(
                " ".join(s.split())[: cram_themes.MAX_WEAK_CHARS] for s in body.weak_spots
            ),
            avoid=tuple(" ".join(a.split())[: cram_themes.MAX_TITLE * 2] for a in body.avoid),
            stretch=body.stretch,
            topic=" ".join(body.topic.split()),
            register=body.register_level or store.load_settings(engine.conn).register,
            learner=learner_of(body.language, body.speaker, body.particle),
            deck=cram_themes.deck_of(entries),
            facts=" ".join(body.facts.split()),
            said=" ".join(body.said.split()),
            frames=tuple(
                cram_themes.Line(" ".join(f.text.split()), " ".join(f.english.split()))
                for f in body.frames
            ),
        )
        # Known for the check: what the deck knows, and the words the app sent, a cram's words not
        # yet studied among them (they're the ones the learner is about to learn).
        known = lexicon_from(
            entries,
            body.language,
            store.load_settings(engine.conn).common_for(body.language),
            [*(e.text for e in wanikani), *(w.text for w in seeds.pool)],
        )
        try:
            themes, used = await cram_themes.write_themes(
                write_cram_themes, body.language, seeds, known, engine.meanings(body.language)
            )
        except cram_themes.ThemesFailed as e:
            ctx.keep_failed_cost("cram_themes", body.language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "cram_themes", body.language, engine.clock(), used.cost_usd()
        )
        if not themes:
            raise HTTPException(503, "Claude had no new themes. Try again.")
        return ThemesOut(
            themes=[
                ThemeOut(
                    title=t.title,
                    why=t.why,
                    word_ids=list(t.word_ids),
                    deck_words=[WordOut(word=c.text, english=c.english) for c in t.deck_words],
                    new_words=[WordOut(word=c.text, english=c.english) for c in t.new_words],
                    questions=[LineOut(text=q.text, english=q.english) for q in t.asks],
                    expects=[
                        ExpectOut(
                            question=LineOut(text=e.question.text, english=e.question.english),
                            answer=LineOut(text=e.answer.text, english=e.answer.english),
                        )
                        for e in t.expects
                    ],
                    says=[LineOut(text=s.text, english=s.english) for s in t.says],
                    unknown=[WordOut(word=c.text, english=c.english) for c in t.unknown],
                )
                for t in themes
            ]
        )

    return routes
