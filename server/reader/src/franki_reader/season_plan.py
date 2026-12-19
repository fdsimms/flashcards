"""A story season's plan, written before its first episode by Opus
(docs/read-and-listen/architecture.md, Stories, "A season planned before it starts").

Sonnet used to plan a season inside its first episode's request, alongside the lines, the recap,
the choices and the glosses, at the effort a story episode is written at (`STORY_EFFORT`). The
plan is the one part every later episode builds on, so it gets a call of its own: the story so
far in, the plan's four parts (`_plan_ask`'s) out, once a season. The episode is then written to
the plan's line "1:", and every episode after it keeps the plan up to date as before. A plan that
can't be written leaves the episode to plan the season itself, as it did before this.
"""

import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any, cast

import anthropic
from anthropic.types.beta import BetaMessageParam, BetaOutputConfigParam

from franki_reader.claude_errors import NoAnswer, answer_text, didnt_answer
from franki_reader.generator import (
    SEASON_EPISODES,
    Effort,
    StoryContext,
    Usage,
    usage_of,
)
from franki_reader.genre import DEFAULT as DEFAULT_GENRE
from franki_reader.genre import Genre
from franki_reader.genre import instruction as genre_instruction
from franki_reader.languages import LANGUAGES, Code

log = logging.getLogger(__name__)

# A stronger model than the episodes' (Sonnet), for one call a season (generator.PRICES).
PLAN_MODEL = "claude-opus-5-5"
PLAN_EFFORT: Effort = "high"
MAX_TOKENS = 32000
# A request that thinks at length; the SDK wants its own timeout for one that could pass 10 minutes.
TIMEOUT_SECONDS = 1200.0

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "question": {"type": "string"},
        "wants": {"type": "array", "items": {"type": "string"}},
        "episodes": {"type": "array", "items": {"type": "string"}},
        "open_threads": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["question", "wants", "episodes", "open_threads"],
    "additionalProperties": False,
}


class PlanFailed(Exception):
    """The plan couldn't be written or read. `usage` is what the call was billed for, if it got an
    answer at all."""

    def __init__(self, message: str, usage: Usage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or Usage()


# The season's first episode as it is about to be asked for, the language and the story's genre;
# returns the plan as `render` writes it, and what the call cost. Raises `PlanFailed`.
WritePlan = Callable[[StoryContext, Code, Genre], Awaitable[tuple[str, Usage]]]

_SYSTEM = f"""\
You plan one season of an ongoing story for someone learning {{language}}. A season is \
{SEASON_EPISODES} episodes that build to a finale. Another writer will write each episode later, \
as a short text of a few paragraphs in {{language}}, using only words the learner already knows \
and a few new ones, and will follow your plan's line for it.

Plan a season worth reading on for:
- One main question that stays open until the finale (episode {SEASON_EPISODES}) and is answered \
there, in a scene the reader sees.
- Every main character wants something this season, and something stands in the way. The main \
characters drive the story: a problem of theirs is solved by what they do, or it costs them \
something, and nobody simply hands them the answer (a job, a room, the money they need).
- Each episode has an event and a place of its own, moves the season on, and could not be swapped \
with another. Raise the stakes toward a turning point in episode {SEASON_EPISODES - 1}.
- Things happen where the characters are, in scenes, rather than as news by phone or message.
- If the story's title or what it was asked to be about names a place or a world, let it show. \
Give episodes a place that belongs to it (a street, a landmark, a kind of transport, a market, a \
local dish), so the story couldn't be set anywhere else. A few details are enough, not a tour.
- Keep every event something that can be shown with everyday words: what people do, say, decide \
and find, in places like homes, shops, streets, work and school. Leave out anything that needs \
technical, legal or medical detail to follow.
- At the end of each episode the reader picks what a character does next, which can bend the \
plan, so give each episode a clear situation to start from rather than a fixed script.
- Each storyline you open (a debt, a secret, a promise, a doubt) either closes within the season \
or is left open on purpose for the next one.

Write in English. Name each character the way the story already does; a new one gets a name that \
suits the setting and isn't one the learner's other stories use.
"""


def request_message(story: StoryContext, genre: Genre) -> str:
    """What the planner is told: the story so far and how the last season ended, or what a new
    story is to be about."""
    parts: list[str] = []
    if story.episode == 1:
        parts.append(
            "This is a new story, and this season is its first. "
            + (f"It's about: {story.about}." if story.about else "Choose what it's about yourself.")
            + " Invent two to four main characters with names, and a place they keep coming back "
            "to."
        )
    else:
        parts.append(
            f'This is season {story.season} of "{story.title}", starting at episode '
            f"{story.episode}. The last season has ended: keep the same characters and setting, "
            "and give them a new problem."
        )
        if story.about:
            parts.append(f"The story was asked to be about: {story.about}.")
        parts.append(f"Characters and setting: {story.cast or 'as in the recaps below'}")
        if story.known:
            parts.append("What's known about each character:\n" + _bullets(story.known))
        if story.recaps:
            parts.append("The story so far, a recap of each episode:\n" + _bullets(story.recaps))
        if story.plan:
            parts.append(
                "The last season's plan, as it stood at its finale. Its open threads are yours to "
                f"pick up or leave:\n{story.plan}"
            )
        if story.ending:
            parts.append(
                "How the finale ended, in its last lines:\n"
                + "\n".join(f"> {ln}" for ln in story.ending)
            )
        if story.chosen:
            parts.append(
                f'The reader chose what the new season is about: "{story.chosen}". Build the '
                "season on that choice."
            )
    if genre != DEFAULT_GENRE:
        parts.append(f"Genre: write {genre_instruction(genre)}")
    if story.taken:
        parts.append(
            "Names the learner's other stories use, not to be given to anyone new here:\n"
            + _bullets(story.taken)
        )
    parts.append(
        'Give the plan in four parts. In "question", the season\'s main question in one sentence. '
        'In "wants", a line for each main character: their name, what they want this season and '
        f'what stands in their way. In "episodes", exactly {SEASON_EPISODES} lines, one for each '
        "episode in order, each saying in a sentence or two what happens in it and where. In "
        '"open_threads", a line for each storyline the season starts that stays open after episode '
        "1."
    )
    return "\n\n".join(parts)


def _bullets(items: tuple[str, ...]) -> str:
    return "\n".join(f"- {item}" for item in items)


def render(answer: Any) -> str:
    """The plan in the shape every episode writes it in (`generator._plan_ask`): a labeled line
    or block for each part, the episodes numbered. Refuses a plan without a question or without
    exactly `SEASON_EPISODES` episodes, which no episode could follow."""
    if not isinstance(answer, dict):
        raise PlanFailed("The plan wasn't an object")
    question = str(answer.get("question") or "").strip()
    episodes = _lines(answer.get("episodes"))
    if not question or len(episodes) != SEASON_EPISODES:
        raise PlanFailed(
            f"The plan had {len(episodes)} episodes"
            + ("" if question else " and no question")
            + f", not {SEASON_EPISODES}"
        )
    wants = _lines(answer.get("wants"))
    threads = _lines(answer.get("open_threads"))
    return "\n".join(
        [
            f"Question: {question}",
            "Wants:",
            *(f"- {w}" for w in wants),
            "Episodes:",
            *(f"{n}: {e}" for n, e in enumerate(episodes, 1)),
            "Open threads:",
            *(f"- {t}" for t in threads),
        ]
    )


def _lines(value: Any) -> list[str]:
    """The non-empty strings of a list, without a number or bullet the model put in front."""
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        text = str(item).strip().lstrip("-•").strip()
        head, colon, rest = text.partition(":")
        if colon and head.strip().isdigit():
            text = rest.strip()
        if text:
            out.append(text)
    return out


def claude_plan(client: anthropic.AsyncAnthropic) -> WritePlan:
    output_config: BetaOutputConfigParam = {
        "effort": PLAN_EFFORT,
        "format": {"type": "json_schema", "schema": SCHEMA},
    }

    async def write(story: StoryContext, language: Code, genre: Genre) -> tuple[str, Usage]:
        messages = [{"role": "user", "content": request_message(story, genre)}]
        try:
            response = await client.beta.messages.create(
                model=PLAN_MODEL,
                max_tokens=MAX_TOKENS,
                system=_SYSTEM.format(language=LANGUAGES[language].name),
                messages=cast(list[BetaMessageParam], messages),
                output_config=output_config,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                timeout=TIMEOUT_SECONDS,
            )
        except anthropic.APIError as e:
            raise PlanFailed(didnt_answer(e, doing="plan the season")) from e
        used = usage_of(response)
        try:
            text = answer_text(response)
        except NoAnswer as e:
            raise PlanFailed(f"No plan ({e.reason})", used) from e
        try:
            answer = json.loads(text)
        except json.JSONDecodeError as e:
            raise PlanFailed("The plan wasn't valid JSON", used) from e
        try:
            return render(answer), used
        except PlanFailed as e:
            raise PlanFailed(str(e), used) from e

    return write
