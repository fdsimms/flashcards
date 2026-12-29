"""
Franki's Sentence frames (src/tools/frames.ts, src/tools/userFrames.ts): sentence patterns with a slot, drilled with
words from the learner's deck. The app's own frames come from `frames_catalog.json`, which the app writes out of its
own definitions (src/tools/framesCatalog.ts, `npm run catalog:frames`; a test fails when the file is stale), so there is
no second copy of them here. The learner's own frames are one collection config value (`frankiFrames`, written by the
app's New frame screen and by add_frames), a JSON object with `frames` (new frames, each with how every language says
it) and `patterns` (a pattern for one of the app's frames, by frame id and language). The rules below are the app's
`userFrameProblems` and `patternProblems`, so a frame this module saves is one the app reads.

These tools list the frames, offer a language's phrase notes to look for new ones in, and save and remove the learner's
own. They never add the cards themselves: a frame's card comes with the rest of the skill cards, from Franki's Add now (Deck
options, Skill cards) after its next sync, or from skills.py's hourly job for a deck whose automatic switch is on.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections.abc import Iterable
from pathlib import Path
from typing import Any

from anki.collection import Collection  # first: the anki package's modules import each other
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from . import crams
from .collection import CollectionManager
from .strict import stray
from .tools import READ, WRITE

USER_FRAMES_KEY = "frankiFrames"  # USER_FRAMES_KEY in src/anki/userFrames.ts
CATALOG: dict[str, Any] = json.loads((Path(__file__).parent / "frames_catalog.json").read_text(encoding="utf-8"))
CATEGORIES: tuple[str, ...] = tuple(CATALOG["categories"])
THEMES: dict[str, str] = {t["id"]: t["title"] for t in CATALOG["themes"]}
LANGUAGES: dict[str, str] = CATALOG["languages"]  # code to the name the notes' Language field uses
ROMAN_LANGUAGES: tuple[str, ...] = tuple(CATALOG["romanLanguages"])
GAP: str = CATALOG["gap"]
SLOT_MARK: str = CATALOG["slotMark"]
MAX_ID: int = CATALOG["limits"]["id"]
MAX_ENGLISH: int = CATALOG["limits"]["english"]
MAX_PATTERN: int = CATALOG["limits"]["pattern"]
MAX_LESSON: int = CATALOG["limits"]["lesson"]
BUILTIN_IDS = {f["id"] for f in CATALOG["frames"]}
ENGLISH_FORMS: tuple[str, ...] = tuple(CATALOG["englishForms"])  # how the English words the slot: participle, past, gerund, comparative, superlative, plural
FORM_LABELS: dict[str, tuple[str, ...]] = {lang: tuple(labels) for lang, labels in CATALOG["formLabels"].items()}  # the forms of a verb a pattern can ask for, by language, as its note's Forms field labels them
CASE_FORM_LABELS: dict[str, tuple[str, ...]] = {lang: tuple(labels) for lang, labels in CATALOG["caseFormLabels"].items()}  # a noun's case forms, the same way (nie mam kawy: "genitive · singular")
NOUN_FORM_LABELS: dict[str, tuple[str, ...]] = {lang: tuple(labels) for lang, labels in CATALOG["nounFormLabels"].items()}  # a noun's other forms: a German one's cases, a Norwegian one's endings, and "plural" where the plural is its Plural field or the rule's (Spanish, French)
ADJECTIVE_FORM_LABELS: dict[str, tuple[str, ...]] = {lang: tuple(labels) for lang, labels in CATALOG["adjectiveFormLabels"].items()}  # a describing word's: Greek's neuter, for a thing nobody has named (Είναι ακριβό)
PATTERN_FORMS: dict[str, tuple[str, ...]] = {lang: FORM_LABELS.get(lang, ()) + CASE_FORM_LABELS.get(lang, ()) + NOUN_FORM_LABELS.get(lang, ()) + ADJECTIVE_FORM_LABELS.get(lang, ()) for lang in {*FORM_LABELS, *CASE_FORM_LABELS, *NOUN_FORM_LABELS, *ADJECTIVE_FORM_LABELS}}  # every `form` a pattern can ask for
POINTS: dict[str, dict[str, Any]] = CATALOG["points"]  # the grammar points a pattern can be practice for: language, name, level
USER_FRAME_ID = re.compile(r"^u-[a-z0-9]+(-[a-z0-9]+)*$")
EM_DASH = "—"

GUIDE = f"""A frame is a sentence you need to be able to say, with one slot for a word from the learner's own deck ("I want to go to the ___").
Each frame has: `english` with {SLOT_MARK} where the word goes; `theme` ({", ".join(THEMES)}); `slot`, one to four kinds of word that fit
({", ".join(CATEGORIES)}), which a note joins with a cat:: tag (note_guide); `kind`, question or statement (it decides which polite ending
Thai takes); `verb` yes when the slot is a bare verb ("Could you ___?"), which leaves the "to" off the English; and `patterns`, how each
language says it. A pattern is the language's own sentence with {SLOT_MARK} where the word goes ("อยากไป___"), and for a language not written
in Latin letters ({", ".join(ROMAN_LANGUAGES)}) `roman` as well: the romanization, or for Japanese the reading in kana, with {SLOT_MARK} in the same place.
Write everyday polite speech, not formal. The slot is a word as it is written in its note, with the pattern's own words around it,
unless the pattern asks for a form of a verb with `form`, a line of the verb note's Forms field ({"; ".join(f"{lang}: {', '.join(labels[:3])}..." for lang, labels in FORM_LABELS.items())}),
or a noun's case form ({"; ".join(f"{lang}: {', '.join(labels[2:4])}..." for lang, labels in CASE_FORM_LABELS.items())}) or its other forms ({"; ".join(f"{lang}: {', '.join(labels[-2:])}" for lang, labels in NOUN_FORM_LABELS.items())}),
or a describing word's ({"; ".join(f"{lang}: {', '.join(labels)}" for lang, labels in ADJECTIVE_FORM_LABELS.items())}): only words whose note has that line fit, except
"plural" in Spanish and French, which every noun has.
Leave out a frame the language can only say by changing the slot word some other way (an adjective that needs a form, a noun that takes
an article by gender).
A pattern can carry a `lesson`: what to know about it, in up to {MAX_LESSON} characters of plain English, written like a beginner's textbook: a sentence or two saying what the pattern is for, with **bold** around the language's own words, then an example
or two, each on a line of its own as `> **Muszę** iść. = I have to go.` (bold only the part that shows the pattern), then the same again for one more thing worth knowing. Put a blank line between a sentence and its examples.
Franki shows it when the frame's card first comes up and from the card's menu; without one the card still opens with the pattern and examples. Say what any grammar term means, and leave out what isn't about this pattern.
A pattern can be practice for one of the language's grammar points (`point`, e.g. "ru.past"; suggest_frames lists the language's as `points`, with which already have a card): the point then
has a card in Franki's Review that opens with its lesson and asks its patterns as short sentences, and the frame gets no card of its own.
Give a point one to three plain sentences, and mark a negative or past one `later: true`, which joins once the plain ones are known. Base a frame on a pattern the learner's phrase notes already show, or one you are sure of, and say which. Show the learner the
frames before calling add_frames; a pattern is not checked by a speaker of the language. The learner's new frames reach Franki at its next sync.
Their cards come with Add now in Deck options, Skill cards, or within the hour from the server for a deck with automatic adding on."""


# ---- the rules (the app's userFrames.ts) ----

# What add_frames takes for a frame and for a pattern. Only what an agent hands over is held to these: a saved
# frame with a key a newer app wrote is still read.
PATTERN_KEYS = ("text", "roman", "english", "slot", "kind", "verb", "inflect", "participle", "form", "lesson", "point", "later")
FRAME_KEYS = ("id", "theme", "english", "slot", "kind", "verb", "inflect", "participle", "patterns")


def stray_keys(f: Any) -> list[str]:
    """What a frame given to add_frames has that it doesn't take."""
    if not isinstance(f, dict):
        return []
    patterns = f.get("patterns")
    found = [stray(f, FRAME_KEYS, "A frame")]
    found += [stray(p, PATTERN_KEYS, f"{language}: a pattern") for language, p in (patterns.items() if isinstance(patterns, dict) else ())]
    return [m for m in found if m]


def _count(s: str, mark: str) -> int:
    return s.count(mark)


def _roman_name(language: str) -> str:
    return "reading" if language == "ja" else "romanization"


def _english_ok(v: Any) -> bool:
    return isinstance(v, str) and bool(v.strip()) and len(v) <= MAX_ENGLISH and _count(v, "{}") == 1 and EM_DASH not in v


def _slot_problem(v: Any) -> str | None:
    if not isinstance(v, list) or not v or len(v) > 4:
        return "Choose one to four kinds of word for the slot."
    if not all(c in CATEGORIES for c in v) or len(set(v)) != len(v):
        return "The slot takes each kind of word once, from the list."
    return None


def pattern_problems(language: str, p: Any) -> list[str]:
    """Why a pattern in `language` can't be used; none when it can."""
    if language not in LANGUAGES:
        return [f'"{language}" is not a language Franki has.']
    if not isinstance(p, dict):
        return ["The pattern is missing."]
    out: list[str] = []
    text = p.get("text")
    if not isinstance(text, str) or not text.strip():
        out.append("The pattern needs text.")
    else:
        if _count(text, GAP) != 1:
            out.append(f"The pattern needs {SLOT_MARK} once, where the word goes.")
        if len(text) > MAX_PATTERN:
            out.append(f"The pattern is longer than {MAX_PATTERN} characters.")
        if EM_DASH in text:
            out.append("The pattern has an em dash. Use a period, comma or parentheses.")
    roman = p.get("roman")
    if roman is None or roman == "":
        if language in ROMAN_LANGUAGES:
            out.append("The reading in kana is missing." if language == "ja" else "The romanization is missing.")
    elif not isinstance(roman, str) or _count(roman, GAP) != 1:
        out.append(f"The {_roman_name(language)} needs {SLOT_MARK} once, in the same place.")
    elif len(roman) > MAX_PATTERN or EM_DASH in roman:
        out.append(f"The {_roman_name(language)} is too long or has an em dash.")
    if "english" in p and not _english_ok(p["english"]):
        out.append(f"The English for this language needs {{}} once and no more than {MAX_ENGLISH} characters.")
    if "slot" in p and (problem := _slot_problem(p["slot"])):
        out.append(problem)
    if "kind" in p and p["kind"] not in ("question", "statement"):
        out.append("Kind is a question or a statement.")
    if "verb" in p and not isinstance(p["verb"], bool):
        out.append("verb is yes or no.")
    if "inflect" in p and p["inflect"] not in ENGLISH_FORMS:
        out.append(f"inflect is one of: {', '.join(ENGLISH_FORMS)}.")
    if "form" in p and p["form"] not in PATTERN_FORMS.get(language, ()):
        out.append(f"form is one of: {', '.join(PATTERN_FORMS[language])}." if language in PATTERN_FORMS
                   else f"form is only for a language whose verb notes have forms: {', '.join(FORM_LABELS)}.")
    if "lesson" in p and not (isinstance(p["lesson"], str) and p["lesson"].strip() and len(p["lesson"]) <= MAX_LESSON and EM_DASH not in p["lesson"]):
        out.append(f"The lesson is plain sentences, up to {MAX_LESSON} characters, with no em dash.")
    if "point" in p and not (isinstance(p["point"], str) and POINTS.get(p["point"], {}).get("language") == language):
        mine = [pid for pid, point in POINTS.items() if point["language"] == language]
        out.append(f"point is one of this language's grammar points: {', '.join(mine) or 'it has none'}.")
    if "later" in p and (not isinstance(p["later"], bool) or "point" not in p):
        out.append("later is yes or no, and only with a point.")
    return out


def frame_problems(f: Any, taken: set[str]) -> list[str]:
    """Why a frame can't be used, given the ids already taken; none when it can."""
    if not isinstance(f, dict):
        return ["The frame is missing."]
    out: list[str] = []
    fid = f.get("id")
    if not isinstance(fid, str) or not USER_FRAME_ID.match(fid) or len(fid) > MAX_ID:
        out.append(f'The id is "u-" and lowercase words joined by hyphens, up to {MAX_ID} characters.')
    elif fid in taken:
        out.append(f"The id {fid} is already used.")
    if f.get("theme") not in THEMES:
        out.append(f"The theme is one of: {', '.join(THEMES)}.")
    if not _english_ok(f.get("english")):
        out.append(f"The English needs {SLOT_MARK} once, where the word goes, and no more than {MAX_ENGLISH} characters.")
    if problem := _slot_problem(f.get("slot")):
        out.append(problem)
    if f.get("kind") not in ("question", "statement"):
        out.append("Kind is a question or a statement.")
    if "verb" in f and not isinstance(f["verb"], bool):
        out.append("verb is yes or no.")
    if "inflect" in f and f["inflect"] not in ENGLISH_FORMS:
        out.append(f"inflect is one of: {', '.join(ENGLISH_FORMS)}.")
    if "participle" in f and not isinstance(f["participle"], bool):
        out.append("participle is yes or no.")
    patterns = f.get("patterns")
    if not isinstance(patterns, dict) or not patterns:
        out.append("Add the pattern for at least one language.")
    else:
        for language, p in patterns.items():
            out.extend(f"{language}: {m}" for m in pattern_problems(language, p))
    return out


def _clean_pattern(p: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"text": p["text"]}
    if isinstance(p.get("roman"), str) and p["roman"]:
        out["roman"] = p["roman"]
    if isinstance(p.get("english"), str):
        out["english"] = p["english"]
    if isinstance(p.get("slot"), list):
        out["slot"] = p["slot"]
    if p.get("kind") in ("question", "statement"):
        out["kind"] = p["kind"]
    if isinstance(p.get("verb"), bool):
        out["verb"] = p["verb"]
    if p.get("inflect") in ENGLISH_FORMS:
        out["inflect"] = p["inflect"]
    elif p.get("participle") is True:
        out["inflect"] = "participle"  # a value saved before `inflect`
    if isinstance(p.get("form"), str):
        out["form"] = p["form"]
    if isinstance(p.get("lesson"), str) and p["lesson"].strip():
        out["lesson"] = p["lesson"].strip()
    if isinstance(p.get("point"), str):
        out["point"] = p["point"]
    if p.get("later") is True:
        out["later"] = True
    return out


def parse(raw: Any) -> tuple[dict[str, Any], list[str]]:
    """The frames in a stored value, with whatever fails the rules left out, and a line for each. Anything that isn't an object has none."""
    out: dict[str, Any] = {"frames": [], "patterns": {}}
    problems: list[str] = []
    if not isinstance(raw, dict):
        return out, problems
    taken = set(BUILTIN_IDS)
    for f in raw.get("frames") if isinstance(raw.get("frames"), list) else []:
        found = frame_problems(f, taken)
        if found:
            problems.append(f"{f.get('id', '?') if isinstance(f, dict) else '?'}: {' '.join(found)}")
            continue
        taken.add(f["id"])
        clean: dict[str, Any] = {k: f[k] for k in ("id", "theme", "english", "slot", "kind")}
        if f.get("verb") is True:
            clean["verb"] = True
        if f.get("inflect") in ENGLISH_FORMS:
            clean["inflect"] = f["inflect"]
        elif f.get("participle") is True:
            clean["inflect"] = "participle"
        clean["patterns"] = {lang: _clean_pattern(p) for lang, p in f["patterns"].items()}
        out["frames"].append(clean)
    if isinstance(raw.get("patterns"), dict):
        for fid, by_language in raw["patterns"].items():
            if fid not in BUILTIN_IDS:
                problems.append(f"{fid}: not one of the app's frames.")
                continue
            if not isinstance(by_language, dict):
                continue
            for language, p in by_language.items():
                found = pattern_problems(language, p)
                if found:
                    problems.append(f"{fid} in {language}: {' '.join(found)}")
                    continue
                out["patterns"].setdefault(fid, {})[language] = _clean_pattern(p)
    return out, problems


def make_id(english: str, taken: set[str]) -> str:
    """An id for a new frame from its English, one `taken` doesn't have (the app's `makeUserFrameId`)."""
    text = re.sub(r"\{\}|___", " ", english).lower()
    text = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    words = [w for w in re.sub(r"[^a-z0-9]+", " ", text).strip().split(" ") if w]
    base = re.sub(r"-+$", "", f"u-{'-'.join(words) or 'frame'}"[: MAX_ID - 3])
    if not USER_FRAME_ID.match(base):
        base = "u-frame"
    fid, n = base, 2
    while fid in taken:
        fid = f"{base}-{n}"
        n += 1
    return fid


def language_code(value: str) -> str:
    """A language's code from its code or its name ("th", "thai"); empty for none."""
    named = value.strip().lower()
    if named in LANGUAGES:
        return named
    return next((code for code, name in LANGUAGES.items() if name == named), "")


# ---- the tools ----


ODD_TAG = "odd::"  # ODD_TAG_PREFIX in src/tools/frames.ts


def odd_frames(tags: Iterable[str]) -> list[str]:
    """The ids of the frames a note's tags leave its word out of (the app's `oddFrames`)."""
    return [t.lower()[len(ODD_TAG):] for t in tags if t.lower().startswith(ODD_TAG) and len(t) > len(ODD_TAG)]


def _plain(html: str) -> str:
    """A field's text on one line, without its tags."""
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()


def _norm_english(s: Any) -> Any:
    """The English as stored: `{}` where the word goes, from what a person writes (___)."""
    return s.replace(SLOT_MARK, "{}", 1) if isinstance(s, str) and "{}" not in s else s


def _norm_pattern(s: Any) -> Any:
    """A pattern or its romanization as stored: one `_`, from ___ as a person writes it."""
    return s.replace(SLOT_MARK, GAP, 1) if isinstance(s, str) and SLOT_MARK in s else s


def _normalized(f: dict[str, Any]) -> dict[str, Any]:
    out = dict(f)
    if "english" in out:
        out["english"] = _norm_english(out["english"])
    patterns = out.get("patterns")
    if isinstance(patterns, dict):
        fixed: dict[str, Any] = {}
        for language, p in patterns.items():
            if isinstance(p, dict):
                q = dict(p)
                for k in ("text", "roman"):
                    if k in q:
                        q[k] = _norm_pattern(q[k])
                if "english" in q:
                    q["english"] = _norm_english(q["english"])
                fixed[language_code(language) or language] = q
            else:
                fixed[language] = p
        out["patterns"] = fixed
    return out


# How many of the latest crams with something picked up `suggest_frames` reads.
LESSONS_READ = 8


def lesson_finds(stored_crams: dict[str, Any], code: str) -> list[dict[str, Any]]:
    """What the learner picked up in their lessons in a language, newest cram first: each cram's jotted words and lesson notes
    (`captured`, `lessonNotes`; crams.py), where a pattern like "not yet ___" usually shows up before any card is made of it."""
    out: list[dict[str, Any]] = []
    for c in reversed(crams.crams_of(stored_crams)):
        if c.get("language") != code:
            continue
        jotted = [w for w in c.get("captured") or [] if isinstance(w, str) and w.strip()]
        notes = c.get("lessonNotes") if isinstance(c.get("lessonNotes"), str) else ""
        if not jotted and not notes.strip():
            continue
        out.append({"cram": c["name"], "date": c["date"], "jotted": jotted, "notes": notes.strip()})
        if len(out) == LESSONS_READ:
            break
    return out


def _stored(col: Collection) -> dict[str, Any]:
    raw = col.get_config(USER_FRAMES_KEY, None)
    return raw if isinstance(raw, dict) else {}


def saved_frames(col: Collection) -> dict[str, Any]:
    """The learner's frames as the app reads them (`userFramesFromConfig`): what fails the rules is left out."""
    return parse(_stored(col))[0]


def _save(col: Collection, data: dict[str, Any]) -> None:
    if data["frames"] or data["patterns"]:
        col.set_config(USER_FRAMES_KEY, data)
    else:
        col.remove_config(USER_FRAMES_KEY)


def _listed(data: dict[str, Any], language: str) -> list[dict[str, Any]]:
    """Every frame, the app's and the learner's, with how `language` says it (or none) when a language is given."""
    out: list[dict[str, Any]] = []
    for f in CATALOG["frames"]:
        patterns = {lang: dict(by[f["id"]]) for lang, by in CATALOG["patterns"].items() if f["id"] in by}
        for lang, p in data["patterns"].get(f["id"], {}).items():
            patterns[lang] = {**p, "replaced": True} if lang in patterns else dict(p)
        out.append({**f, "user": False, "patterns": patterns})
    out.extend({**f, "user": True} for f in data["frames"])
    if language:
        for item in out:
            item["pattern"] = item.pop("patterns").get(language)
    return out


def register(server: MCPServer, cm: CollectionManager) -> None:
    """The frame tools: list_frames, odd_sentences, suggest_frames, add_frames and remove_frames."""

    @server.tool(annotations=READ)
    async def list_frames(language: str = "") -> dict[str, Any]:
        """Every Sentence frame: the app's own and the ones the learner added. A frame has an id, a theme, its `english` ({} where the
        word goes), the kinds of word its `slot` takes (a note joins a kind with a cat:: tag), question or statement, and how each language
        says it. With a language (a code, th, or its name, thai) each frame has that language's `pattern` instead, null where it lacks one,
        so you can see which frames a language still needs. A pattern's `also` is the other
        ways the app teaches to say it, shown with the answer and counted right (the app's own patterns only). `problems` says what was
        left out of the learner's saved frames and why."""
        code = language_code(language) if language else ""
        if language and not code:
            raise ToolError(f'"{language}" is not a language Franki has. Use a code or a name: {", ".join(f"{c} ({n})" for c, n in LANGUAGES.items())}.')
        data, problems = parse(await cm.read(_stored))
        return {"language": code or None, "themes": THEMES, "kinds_of_word": list(CATEGORIES), "frames": _listed(data, code), "problems": problems}

    @server.tool(annotations=READ)
    async def odd_sentences(language: str = "") -> dict[str, Any]:
        """The sentences the learner said are odd in Review ("This sentence is odd"), as an odd:: tag on the word's note: each with the word, its
        meaning and tags, and the frame's `english` ({} where the word goes) and `pattern`. Franki already leaves that word out of that
        frame. Look for what made it odd, since the same fault makes other sentences odd: a wrong or missing trans, eng::, en:: or cat:: tag
        (note_guide says what each is for), a first sense of Meaning that isn't the everyday one, or, with the tags right, a word that
        only never fits this frame. Show the user what you'd change and wait for their go-ahead. Once the note is mended, offer to take
        the odd:: tag off (update_notes remove_tags) so the word can come up there again; leave it on a word that never fits."""
        code = language_code(language) if language else ""
        if language and not code:
            raise ToolError(f'"{language}" is not a language Franki has. Use a code or a name: {", ".join(f"{c} ({n})" for c, n in LANGUAGES.items())}.')

        def look(col: Collection) -> list[dict[str, Any]]:
            by_language: dict[str, dict[str, dict[str, Any]]] = {}
            data, _ = parse(_stored(col))
            found = []
            for nid in col.find_notes(f'"tag:{ODD_TAG}*"'):
                n = col.get_note(nid)
                said = language_code(_plain(n["Language"])) if "Language" in n else ""
                if code and said != code:
                    continue
                if said not in by_language:
                    by_language[said] = {f["id"].lower(): f for f in _listed(data, said)}
                for fid in odd_frames(n.tags):
                    frame = by_language[said].get(fid)
                    pattern = frame.get("pattern") if frame else None
                    found.append({
                        "note_id": nid, "entry": _plain(n["Entry"]) if "Entry" in n else "", "meaning": _plain(n["Meaning"]) if "Meaning" in n else "",
                        "language": said or None, "tags": list(n.tags), "odd_tag": ODD_TAG + fid,
                        # A frame the learner removed since, or one a later version of the app dropped, has neither.
                        "english": frame["english"] if frame else None, "pattern": pattern["text"] if pattern else None,
                    })
            return found

        sentences = await cm.read(look)
        return {"total": len(sentences), "sentences": sentences}

    @server.tool(annotations=READ)
    async def suggest_frames(language: str, limit: int = 60) -> dict[str, Any]:
        """Where to look for new frames in a language: what the learner picked up in their latest lessons (`from_lessons`: each cram's jotted
        words and lesson notes, newest first; look here first, since a pattern met in a lesson is the one they want to use), its phrase
        notes (PartOfSpeech phrase) with their meaning and an example, the frames
        it already has, its grammar points (`points`, each with the frames that are practice for it), the forms of a verb a pattern can ask
        for (`forms`), and how to write one (`guide`). Read the phrases for patterns with a slot, such as "ไม่ใส่ผักชี" or "下さい", and propose
        frames from them; the learner reviews them, and add_frames saves the ones they approve. Nothing is saved here."""
        code = language_code(language)
        if not code:
            raise ToolError(f'"{language}" is not a language Franki has. Use a code or a name: {", ".join(f"{c} ({n})" for c, n in LANGUAGES.items())}.')
        name = LANGUAGES[code]

        def look(col: Collection) -> tuple[int, list[dict[str, Any]]]:
            ids = col.find_notes(f'"note:Omnilanguage" "Language:{name}" "PartOfSpeech:phrase" -tag:skill')
            found = []
            for nid in list(ids)[: max(1, min(limit, 200))]:
                n = col.get_note(nid)
                strip = lambda f: _plain(n[f] if f in n else "")  # noqa: E731
                found.append({"note_id": nid, "entry": strip("Entry"), "meaning": strip("Meaning"), "example": strip("Context")})
            return len(ids), found

        total, notes = await cm.read(look)
        lessons = lesson_finds(await cm.read(crams._stored), code)
        data, problems = parse(await cm.read(_stored))
        have = [{"id": f["id"], "english": f["english"], "pattern": f["pattern"]["text"] if f["pattern"] else None} for f in _listed(data, code)]
        return {
            "language": code, "from_lessons": lessons, "phrase_notes_total": total, "phrase_notes": notes,
            "frames": have, "problems": problems, "guide": GUIDE,
            # The language's grammar points a pattern can be practice for, in the order they are learned, each with the frames that already are.
            "points": [
                {"id": pid, "name": point["name"], "frames": [f["id"] for f in _listed(data, code) if f["pattern"] and f["pattern"].get("point") == pid]}
                for pid, point in sorted(POINTS.items(), key=lambda kv: kv[1]["level"] or 0) if point["language"] == code
            ],
            "forms": list(PATTERN_FORMS.get(code, ())),
        }

    @server.tool(annotations=WRITE)
    async def add_frames(frames: list[dict[str, Any]] | None = None, patterns: dict[str, Any] | None = None) -> dict[str, Any]:
        """Saves frames the learner approved, in their collection (a sync carries them to Franki). `frames` are new ones: {english ("I want to
        see ___."), theme, slot (kinds of word), kind (question or statement), patterns: {language code: {text ("อยากเจอ___"), roman ("yàak
        jəəi ___", for a language not in Latin letters), form (which form of the verb the pattern takes, a line of its Forms field, e.g. "te-form · plain" or "past · он"), point (the grammar point it is practice for, e.g. "ru.past") and later (true for a negative or past sentence of that point)}}, verb (the slot is a verb) and inflect (participle, past, gerund, comparative, superlative or plural: how the English words the slot, "eaten", "ate", "eating", "bigger", "biggest", "apples") only when they apply}. The id is made from the English unless
        you give one ("u-" then words); a frame with an id that is already saved replaces it. `patterns` adds or replaces how a language says
        one of the app's own frames: {frame id: {language code: {text, roman}}}. Everything is checked first and nothing is saved if any frame
        is wrong; the error says what to fix. list_frames shows the ids and kinds of word; suggest_frames has the rules and the phrase
        notes to base a frame on. The cards come when the learner taps Add now in Franki's Deck options, Skill cards, or from the
        server's hourly job for a deck whose skill cards are added automatically (set_skill_cards auto)."""
        if not frames and not patterns:
            raise ToolError("Give frames, patterns, or both. suggest_frames says how to write them.")
        if patterns is not None and not isinstance(patterns, dict):
            raise ToolError("patterns is an object from a frame id to a language code to a pattern.")

        def save(col: Collection) -> dict[str, Any]:
            data, _ = parse(_stored(col))
            taken = set(BUILTIN_IDS) | {f["id"] for f in data["frames"]}
            replaced: list[str] = []
            saved: list[str] = []
            errors: list[str] = []
            for i, raw in enumerate(frames or []):
                f = _normalized(raw) if isinstance(raw, dict) else raw
                if isinstance(f, dict) and not f.get("id") and isinstance(f.get("english"), str):
                    f["id"] = make_id(f["english"], taken)
                fid = f.get("id") if isinstance(f, dict) else None
                own = {x["id"] for x in data["frames"]}
                problems = stray_keys(f) + frame_problems(f, taken - ({fid} if fid in own else set()))
                if problems:
                    errors.append(f"Frame {i + 1} ({fid or 'no id'}): {' '.join(problems)}")
                    continue
                if fid in own:
                    replaced.append(fid)
                data["frames"] = [x for x in data["frames"] if x["id"] != fid] + [f]
                taken.add(fid)
                saved.append(fid)
            for fid, by_language in (patterns or {}).items():
                if fid not in BUILTIN_IDS:
                    errors.append(f"{fid}: not one of the app's frames. list_frames has them.")
                    continue
                for language, p in (by_language if isinstance(by_language, dict) else {}).items():
                    code = language_code(language) or language
                    q = {k: (_norm_pattern(v) if k in ("text", "roman") else v) for k, v in p.items()} if isinstance(p, dict) else p
                    unknown = stray(q, PATTERN_KEYS, "A pattern")
                    problems = [*([unknown] if unknown else []), *pattern_problems(code, q)]
                    if problems:
                        errors.append(f"{fid} in {code}: {' '.join(problems)}")
                        continue
                    data["patterns"].setdefault(fid, {})[code] = q
            if errors:
                raise ToolError("Nothing was saved. " + " ".join(errors))
            clean, problems = parse(data)
            if problems:
                raise ToolError("Nothing was saved. " + " ".join(problems))
            _save(col, clean)
            return {"saved": saved, "replaced": replaced, "patterns_saved": sorted(patterns or {}), "frames_total": len(clean["frames"])}

        out = await cm.write(save)
        out["next"] = (
            "Franki reads these at its next sync. Add the cards with Add now in Deck options, Skill cards, or let the server add them within the "
            "hour for a deck with automatic adding on (skill_cards says which). They start suspended and come two at a time."
        )
        return out

    @server.tool(annotations=WRITE)
    async def remove_frames(ids: list[str], language: str = "") -> dict[str, Any]:
        """Removes frames the learner added, by id (list_frames shows `user` for each). With a language, only that language's pattern goes: the
        frame stays if it has another language's. An id of one of the app's own frames removes the learner's replacement patterns for it,
        for that language or all, and the app's pattern comes back; the app's own frames can't be removed. A card already added stays in the
        deck until it is deleted from Skill cards. Nothing is saved if an id is not found."""
        code = language_code(language) if language else ""
        if language and not code:
            raise ToolError(f'"{language}" is not a language Franki has.')

        def save(col: Collection) -> dict[str, Any]:
            data, _ = parse(_stored(col))
            mine = {f["id"] for f in data["frames"]}
            missing = [i for i in ids if i not in mine and i not in data["patterns"]]
            if missing:
                raise ToolError(f"Nothing was removed. Not among the frames you added or replaced: {', '.join(missing)}.")
            removed: list[str] = []
            for fid in ids:
                if fid in mine:
                    frame = next(f for f in data["frames"] if f["id"] == fid)
                    if code and set(frame["patterns"]) - {code}:
                        frame["patterns"].pop(code, None)
                    else:
                        data["frames"] = [f for f in data["frames"] if f["id"] != fid]
                    removed.append(fid)
                elif fid in data["patterns"]:
                    if code:
                        data["patterns"][fid].pop(code, None)
                        if not data["patterns"][fid]:
                            del data["patterns"][fid]
                    else:
                        del data["patterns"][fid]
                    removed.append(fid)
            _save(col, data)
            return {"removed": removed, "frames_total": len(data["frames"])}

        return await cm.write(save)
