"""
What your words take (src/tools/takesCards.ts): a skill card per word whose KeyForms has a `takes:` line, holding a few
sentences that use it. Claude writes the sentences here; the card is added suspended and tagged skill::unchecked, and
nothing reaches review until the learner has ticked them in Franki (the deck's Skill cards, What your words take).
The card's sides come from `skill_catalog.json` (`takesCard`), so the app and the server write the same card.
"""

from __future__ import annotations

import re
from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other
from anki.consts import CARD_TYPE_REV
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from . import omnilanguage
from .collection import CollectionManager
from .skills import CATALOG, NOTE_TYPE, SUBDECK, TAG, _esc, language_of_deck
from .strict import StrictModel
from .tools import READ, WRITE, _deck_id, search_text

TAKES_TAG = f"{TAG}::takes::"  # TAKES_CARD_TAG in src/tools/takesCards.ts
UNCHECKED_TAG = f"{TAG}::unchecked"  # SKILL_UNCHECKED_TAG in src/core/skillTag.ts
KNOWN_DAYS = 7  # GURU_INTERVAL_DAYS in src/core/progress.ts: a review card spaced this far out is known well enough
SENTENCES = range(3, 6)
_BOLD = re.compile(r"<b>(.*?)</b>", re.DOTALL)


class Sentence(StrictModel):
    english: str
    sentence: str


class TakesCard(StrictModel):
    note_id: int
    sentences: list[Sentence]


def takes_of(note: Any) -> str:
    """What the note's KeyForms `takes:` line says, or "" (`parseKeyForms` in src/core/wordGrammar.ts)."""
    if "KeyForms" not in note:
        return ""
    for line in omnilanguage.plain(note["KeyForms"]).split("\n"):
        label, sep, value = line.partition(":")
        if sep and label.strip().lower() == "takes":
            return value.strip()
    return ""


def _known(note: Any) -> bool:
    return any(c.type == CARD_TYPE_REV and c.ivl >= KNOWN_DAYS for c in note.cards())


def _with_card(col: Collection) -> set[int]:
    """The ids of the notes that already have a takes card."""
    found = set()
    for nid in col.find_notes(f"tag:{TAKES_TAG}*"):
        for tag in col.get_note(nid).tags:
            if tag.lower().startswith(TAKES_TAG) and tag[len(TAKES_TAG) :].isdigit():
                found.add(int(tag[len(TAKES_TAG) :]))
    return found


def _deck(col: Collection, name: str) -> tuple[str, str]:
    real = col.decks.name(_deck_id(col, name))
    language = language_of_deck(real)
    if not language:
        raise ToolError(f'"{real}" has no language in its name. Use a deck named after its language, such as German.')
    return real, language


def _candidates(col: Collection, deck_name: str) -> list[Any]:
    """The deck's words that say what they take and have no takes card."""
    have = _with_card(col)
    out = []
    for nid in col.find_notes(f'"deck:{search_text(deck_name)}" -tag:{TAG} KeyForms:*takes*'):
        note = col.get_note(nid)
        if nid not in have and takes_of(note):
            out.append(note)
    return out


def _sentence_html(sentence: str, entry: str) -> str:
    """The sentence as the card keeps it: escaped, with only its <b> marks."""
    parts = _BOLD.split(sentence.strip())
    if len(parts) < 3 or any("<b>" in p or "</b>" in p for p in parts) or not all(p.strip() for p in parts[1::2]):
        raise ToolError(f'{entry}: put <b></b> around the words that show what it takes, in "{sentence}". No other markup.')
    return "".join(f"<b>{_esc(p)}</b>" if i % 2 else _esc(p) for i, p in enumerate(parts))


def _build(col: Collection, deck_name: str, language: str, cards: list[TakesCard]) -> list[tuple[str, str, list[str]]]:
    """Each card's Front, Back and tags. Raises for the first thing wrong, before anything is written."""
    words = {n.id: n for n in _candidates(col, deck_name)}
    name = CATALOG["languages"][language]["name"]
    template = CATALOG["takesCard"]
    out = []
    for card in cards:
        note = words.pop(card.note_id, None)
        if note is None:
            raise ToolError(f"Note {card.note_id} isn't a word in {deck_name} that says what it takes and has no card yet (takes_words lists them), or it's listed twice.")
        entry = omnilanguage.plain(note["Entry"] if "Entry" in note else note.fields[0]).strip()
        if len(card.sentences) not in SENTENCES:
            raise ToolError(f"{entry}: give {SENTENCES.start} to {SENTENCES.stop - 1} sentences.")
        if len({s.english.strip() for s in card.sentences}) != len(card.sentences) or not all(s.english.strip() for s in card.sentences):
            raise ToolError(f"{entry}: each sentence needs its own English.")
        items = "".join(f"<li>{_esc(s.english.strip())}<br>{_sentence_html(s.sentence, entry)}</li>" for s in card.sentences)
        front = template["front"].replace("{language}", _esc(name)).replace("{entry}", _esc(entry))
        back = template["back"].replace("<ol></ol>", f"<ol>{items}</ol>")
        out.append((front, back, [TAG, f"{TAKES_TAG}{note.id}", f"{TAG}::lang::{language}", UNCHECKED_TAG]))
    return out


def register(server: MCPServer, cm: CollectionManager) -> None:
    """The tools for What your words take: takes_words and add_takes_cards."""

    @server.tool(annotations=READ)
    async def takes_words(deck: str, limit: int = 10) -> dict[str, Any]:
        """Words in a language deck whose KeyForms says what they take (a case or a preposition), that the user
        knows well (a review a week or more out) and that have no practice card yet: each with its note_id,
        entry, what it takes, meaning and example. Write sentences for them with add_takes_cards.
        `not_known_yet` counts the words left out because the user doesn't know them well yet."""

        def run(col: Collection) -> dict[str, Any]:
            name, _ = _deck(col, deck)
            found = _candidates(col, name)
            known = [n for n in found if _known(n)]
            words = [
                {
                    "note_id": n.id,
                    **{key: omnilanguage.plain(n[field]).strip() for key, field in (("entry", "Entry"), ("meaning", "Meaning"), ("example", "Context")) if field in n},
                    "takes": takes_of(n),
                }
                for n in known[: max(1, limit)]
            ]
            return {"deck": name, "words": words, "known_words": len(known), "not_known_yet": len(found) - len(known)}

        return await cm.read(run)

    @server.tool(annotations=WRITE)
    async def add_takes_cards(deck: str, cards: list[TakesCard], dry_run: bool = True) -> dict[str, Any]:
        """Adds practice cards for what words take, from takes_words. For each word give 3 to 5 sentences: the
        English the user is shown, and the sentence they should say in the language, with <b></b> around just the
        words that show what the word takes (the preposition and the changed words: "<b>Mir</b> fällt nichts ein.").
        Each sentence must use the word with what it takes, be natural, use everyday words the user is likely
        to know, and differ from the others in subject, tense or object, so the pattern is practiced rather than
        one sentence learned. Each review asks one of them. The cards are added suspended and unchecked: the user
        ticks the sentences in Franki (the deck's options, Add skill cards, What your words take) before anything
        is reviewed, so tell them to check there. With dry_run (the default) nothing is written."""

        def run(col: Collection) -> dict[str, Any]:
            name, language = _deck(col, deck)
            built = _build(col, name, language, cards)
            if dry_run:
                return {"would_add": len(built), "written": 0}
            nt = col.models.by_name(NOTE_TYPE)
            if not nt or not {"Front", "Back"} <= {f["name"] for f in nt["flds"]}:
                raise ToolError(f"These cards need a {NOTE_TYPE} note type with Front and Back fields, and the collection doesn't have one.")
            subdeck = f"{name}::{SUBDECK}"
            did = col.decks.id_for_name(subdeck) or col.decks.id(subdeck)
            suspend: list[int] = []
            for front, back, tags in built:
                note = col.new_note(nt)
                note["Front"], note["Back"], note.tags = front, back, tags
                col.add_note(note, did)
                suspend += [c.id for c in note.cards()]
            if suspend:
                col.sched.suspend_cards(suspend)
            return {"deck": subdeck, "added": len(built), "next": "Ask the user to check the sentences in Franki: the deck's options, Add skill cards, What your words take."}

        return await (cm.read(run) if dry_run else cm.write(run))
