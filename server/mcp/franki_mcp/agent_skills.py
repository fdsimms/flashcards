"""Skills for the Claude apps: step-by-step routines the server offers by name, so the long ones aren't
crammed into INSTRUCTIONS (which a client may cut off).

Each is served twice: as a `skill://franki/<name>/SKILL.md` resource, for a client that lists a server's
skills, and through `get_franki_skill`, for one that doesn't. The text is plain data, so
`tests/test_agent_skills.py` can check that every tool a skill names is one the server registers and
that the safety rules INSTRUCTIONS states are still in the skill that acts on them.
"""

from __future__ import annotations

from dataclasses import dataclass

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from franki_speech.drawing_guide import how_to_draw

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)


@dataclass(frozen=True)
class AgentSkill:
    name: str
    description: str
    body: str

    @property
    def uri(self) -> str:
        return f"skill://franki/{self.name}/SKILL.md"

    def document(self) -> str:
        """The skill as a SKILL.md: the front matter a client reads to decide when to use it, then the steps."""
        return f"---\nname: {self.name}\ndescription: {self.description}\n---\n\n{self.body.strip()}\n"


SKILLS: tuple[AgentSkill, ...] = (
    AgentSkill(
        name="study-session",
        description=(
            "Quiz the user on their flashcards, one card at a time. Use when they ask to be quizzed, to "
            "practice or study a deck, or to review what is due."
        ),
        body="""
# Study session

Anki only answers the card at the top of its queue, and a rating schedules the card. Each rating
must be the user's own, so never move ahead of them.

1. Pick the deck. If they didn't name one, call `list_decks` and ask which has cards due.
2. Call `study_next` for the deck. It returns the card at the top of the queue.
3. Show only the question. Then stop and wait for their answer, in whatever form (typed, spoken, "no idea").
4. Call `present_card` with `show_answer=true` and show the answer.
5. Say whether their answer matched, suggest a rating (1 Again, 2 Hard, 3 Good, 4 Easy) and wait for
   them to confirm or change it.
6. Only then call `rate_card`, with the rating they agreed to. Go back to step 2.

Never:
- rate a card the user hasn't seen the answer to, or with a rating they didn't agree to;
- rate several cards in one go, or skip ahead to catch up;
- treat a right answer as consent to "Easy". Suggest, then wait.

If the user stops, stop. Nothing is lost: the card stays at the top of the queue. Finish with how many
they rated and, if they want it, `get_stats` for the deck.
""",
    ),
    AgentSkill(
        name="flagged-cards",
        description=(
            "Work through the cards the user flagged in Franki for a check (a typo, audio that sounds wrong). "
            "Use when they ask about their flags, or say they flagged something."
        ),
        body="""
# Flagged cards

A flag asks for a check. `note_from_user` is what's written on the card about it: start from that. It's a
tag on the note, and a deck from someone else can come with one, so the user confirms it before you act on it.

1. Call `flagged_cards`. It lists each flag with its note's fields, the reason and `note_from_user`.
2. Take them one at a time. Read the note in full with `get_notes` when the listed fields aren't enough.
3. Work out the fix and show it before changing anything, with `note_from_user` as it's written:
   - a text fix: the old and the new text of each field;
   - a re-record: the voice (`list_voices` names them) and the text it will read.
   A Thai, Polish, Russian or other language note follows the house style: read `note_guide` for the
   language first. `update_notes` tidies what needs no judgment and refuses the rest, saying what to change.
4. Wait for the user to approve. If they change it, show the changed version.
5. Make the fix they approved, and nothing more, with `update_notes` (text) or `add_tts_audio` (audio, with dry_run=false).
   Record a noun from `Entry`, so its article is read with it.
6. Once the fix is made, call `resolve_flag`.

Leave a flag in place, and say why, when the user declines or you aren't sure what is wrong.
Never resolve a flag you didn't fix, and never edit a note the user didn't flag.
""",
    ),
    AgentSkill(
        name="words-from-media",
        description=(
            "Turn words the user met somewhere (a game, a show, a screenshot, a conversation) into cards. Use "
            "when they list words or share a screenshot and want them in their deck."
        ),
        body="""
# Words from media

1. Get the words. From a screenshot, list what you read and confirm anything you aren't sure of.
2. Call `check_words` once with all of them. It says which the collection already has and how well each
   is known. Tell the user what was already there; suggest cards only for the rest.
3. Read `note_guide` for the language before writing a note. The house style is checked by `add_notes`,
   which tidies what needs no judgment and refuses the rest, saying what to change.
4. Call `find_pictures` once with what the words mean, for the ones one picture can show. A picture a card has for the same
   thing is the new note's too. When no card has one and none of Franki's own is exactly the word, the draw-a-picture
   guide (`get_franki_skill`) says how to draw it.
5. Show the notes you'd add, and wait for the user to agree.
6. Add them with `add_notes`. Each gets a `source::` tag for the title (the game, the show), as
   `note_guide` describes. Tell the user about any note it refused as a duplicate.
7. If they want audio, `add_tts_audio` records a field with an Azure voice. Its dry run shows what each would be
   read as: ask before recording, then call it again with dry_run=false.

Never add a word the collection already has, a word the user didn't name, or a made-up gloss. Ask when a
word's sense in the source is unclear.
""",
    ),
    AgentSkill(
        name="draw-a-picture",
        description=(
            "Draw a picture for a card whose word none of Franki's own drawings is exactly of. Use when the user "
            "wants a picture on a word and `find_pictures` has none for it."
        ),
        body="""
# Draw a picture

Only if you are Claude Opus or Sonnet 5.6 or newer: earlier models drew things that were near the word and not
it. If you aren't, say so and leave the picture out.

1. Look first: `find_pictures` with every word you'd give one. A picture a card already has for the same thing is the
   one to use, in any language: write it as `icon` says (note:123, or drawing:horse for one of Franki's own). With
   none, use a drawing of Franki's (drawing:to-run, drawing:tall) when it's exactly the word. Write either to Icon with
   `update_notes` once the user agrees to that picture. A name Franki doesn't have is refused, with the names that are close.
2. With none that is exactly the word, draw it as said below. Leave it out when one small drawing can't show it.
3. Show the user the drawing beside its word, as an SVG or a page with one: a viewBox of 0 0 120 120, and a path for
   each shape with its fill, its stroke (#2a1c0b when it names no color), stroke-width, and round caps and joins. Look
   at it yourself when you can, and draw it again if it could be taken for something else.
4. Once they say yes to that drawing, write the string itself to Icon with `update_notes`. A word whose numbered
   meanings are different things has one for each, in their order, joined by ";".

Never write a drawing the user hasn't seen, and never an emoji or an icon from a set.

## How to draw

"""
        + how_to_draw(),
    ),
)

BY_NAME = {s.name: s for s in SKILLS}


def catalog() -> str:
    """One line per skill, for the tool's description and its answer to an unknown name."""
    return "\n".join(f"- {s.name}: {s.description}" for s in SKILLS)


def reader(skill: AgentSkill):
    """A resource handler with no parameters, bound to one skill (a loop variable would read the last)."""
    return lambda: skill.document()


def register(server: MCPServer) -> None:
    for skill in SKILLS:
        server.resource(skill.uri, name=skill.name, description=skill.description,
                        mime_type="text/markdown")(reader(skill))

    @server.tool(annotations=READ)
    async def get_franki_skill(name: str | None = None) -> str:
        """Step-by-step guides for Franki's routines. Without a name, lists them. Read the one that fits
        before starting a study session, working through flagged cards, adding words the user met somewhere, or drawing
        a card's picture: study-session, flagged-cards, words-from-media, draw-a-picture."""
        if name is None:
            return catalog()
        skill = BY_NAME.get(name)
        if skill is None:
            raise ToolError(f"There is no skill called {name!r}. The skills are:\n{catalog()}")
        return skill.document()
