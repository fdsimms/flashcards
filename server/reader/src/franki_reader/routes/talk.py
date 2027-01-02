"""One-minute talk: what was said, split into words and, on the days that ask for it, corrected (talk.py)."""

from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from franki_reader import corrections, store, talk
from franki_reader.languages import Code
from franki_reader.routes.context import NO_CLAUDE, AppContext
from franki_reader.situations import SituationFailed
from franki_reader.speaker import Speaker, learner_of


class TalkIn(BaseModel):
    language: Code
    topic: str = Field(min_length=1, max_length=talk.MAX_TOPIC)
    # What the phone heard, spaces tidied: a fix's `said` is looked up in it again there.
    text: str = Field(min_length=1, max_length=talk.MAX_TALK)
    # Whether to correct it. A topic's last day shows how fast it was said, which needs only its words.
    fix: bool = True
    # The learner's own forms (speaker.py), and Thai's polite ending.
    speaker: Speaker | None = None
    particle: Literal["khrap", "kha"] | None = None


class TalkMistakeOut(BaseModel):
    """The journal's kind of mistake a fix, or a reply's correction, is of (journal.named_kind)."""

    kind: str
    name: str
    case: str | None
    governor: str | None


class TalkWordOut(BaseModel):
    word: str
    english: str


class TalkFixOut(BaseModel):
    said: str
    corrected: str
    corrected_english: str
    note: str
    # Words the fix needed that they didn't have, to add from under it.
    new_words: list[TalkWordOut] = Field(default_factory=list)
    # None when Claude named none: the fix is still shown, but not counted with the mistakes.
    mistake: TalkMistakeOut | None
    # Its id where it's kept (corrections.py), to mark it as no mistake with.
    correction: int | None = None


class TalkOut(BaseModel):
    words: list[str]
    fixes: list[TalkFixOut]


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    engine = ctx.engine

    @routes.post("/api/talk", dependencies=ctx.authed, response_model=TalkOut)
    async def check_talk(body: TalkIn) -> dict[str, Any]:
        """A talk's words, and at most two things to fix, which are kept with the other corrections.
        Never grades a card."""
        said = talk.Talk(
            body.language,
            " ".join(body.topic.split()),
            " ".join(body.text.split()),
            learner_of(body.language, body.speaker, body.particle),
        )
        _, lexicon = engine.snapshot(body.language)
        words = talk.words_of(said.text, lexicon)
        if not body.fix or not words:
            return {"words": words, "fixes": []}
        if ctx.check_talk is None:
            raise HTTPException(503, NO_CLAUDE.replace("your writing", "your talk"))
        try:
            answer, used = await ctx.check_talk(said)
        except SituationFailed as e:
            ctx.keep_failed_cost("talk", body.language, e.usage)
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "talk", body.language, engine.clock(), used.cost_usd())
        fixes = talk.clean_fixes(answer, said, lexicon)
        found = talk.corrections_of(fixes)
        kept = corrections.keep(engine.conn, body.language, "talk", found.values(), engine.clock())
        for i, k in zip(found, kept, strict=True):
            if k is not None:
                # Already said to be no mistake: the fix is shown again, and counted nowhere.
                fixes[i] |= {"mistake": None} if k.dismissed else {"correction": k.id}
        return {"words": words, "fixes": fixes}

    return routes
