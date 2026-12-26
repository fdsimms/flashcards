"""Help for the app's cards: memory hints, questions about a card, a verb's aspect partner,
example sentences glossed, and a Japanese verb's forms."""

from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from franki_reader import (
    ai_ipa,
    ask_card,
    aspect,
    conjugation,
    fix_card,
    meanings,
    reading_lines,
    store,
    wanikani_senses,
)
from franki_reader.coverage import Checker, is_word
from franki_reader.ipa import ipa_of_entry
from franki_reader.languages import Code
from franki_reader.mnemonics import (
    MnemonicRequest,
    MnemonicsFailed,
)
from franki_reader.reader import compound_parts, render_parts, render_sentence
from franki_reader.routes.context import AppContext

MAX_GLOSS_SENTENCES = 1000  # example sentences one /api/glosses call can ask about
MAX_CONJUGATIONS = 100  # verbs one /api/conjugations call can ask about: fill_forms' most a call
# Entries one /api/pronunciations call can ask about: fill_pronunciation's most a call.
MAX_PRONUNCIATIONS = 100


class VerbIn(BaseModel):
    entry: str = Field(min_length=1, max_length=200)
    # The note's KanaReading, for each form's reading (Sudachi's when it's empty).
    reading: str = Field(default="", max_length=200)


class ConjugationsIn(BaseModel):
    verbs: list[VerbIn] = Field(max_length=MAX_CONJUGATIONS)


class PronunciationIn(BaseModel):
    language: Code
    entry: str = Field(min_length=1, max_length=200)
    # The note's KanaReading for Japanese, which the IPA is written from (Sudachi's when empty), and its
    # Transliteration for Thai, which a compound's IPA put together from its parts is checked against.
    reading: str = Field(default="", max_length=200)
    # The note's example sentence, which tells Claude which word it is and where the stress falls
    # when `ask_claude` is set.
    line: str = Field(default="", max_length=400)


class PronunciationsIn(BaseModel):
    entries: list[PronunciationIn] = Field(max_length=MAX_PRONUNCIATIONS)
    # Have Claude write the IPA of a single word the tables have none for (a few cents a batch).
    ask_claude: bool = False


class PronunciationOut(BaseModel):
    ipa: str
    source: str


class PronunciationsOut(BaseModel):
    pronunciations: list[PronunciationOut | None]
    claude: Literal["not asked", "ok", "off", "failed"]


class MnemonicIn(BaseModel):
    language: Code
    entry: str = Field(min_length=1, max_length=200)
    meaning: str = Field(min_length=1, max_length=300)
    transliteration: str = Field(default="", max_length=200)
    context: str = Field(default="", max_length=500)


class GlossSentence(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    # The sentence's translation, which tells Claude which sense a word has.
    english: str = Field(default="", max_length=1000)
    # A card's headword, to come back split into the words it is made of (Thai compounds) instead of
    # segmented as a sentence is, which keeps a compound whole because it is a word.
    parts: bool = False


class GlossesIn(BaseModel):
    language: Code
    sentences: list[GlossSentence] = Field(max_length=MAX_GLOSS_SENTENCES)


class ReadingLinesIn(BaseModel):
    language: Code
    # Deck entries as written (a card's headword), a study session's worth.
    words: list[str] = Field(max_length=reading_lines.MAX_WORDS)


class WordMeaningIn(BaseModel):
    language: Code
    word: str = Field(min_length=1, max_length=80)
    # The English of the line the word was tapped in, which tells Claude which sense is meant.
    english: str = Field(default="", max_length=1000)


class CardTurnIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1500)


class AskCardIn(BaseModel):
    # The card's language when the app knows it (an Omnilanguage note); other note types send none.
    language: Code | None = None
    front: str = Field(max_length=1500)
    back: str = Field(max_length=1500)
    details: str = Field(default="", max_length=2000)
    turns: list[CardTurnIn] = Field(min_length=1, max_length=40)


class FixCardIn(BaseModel):
    language: Code | None = None
    # The note's fields as stored (HTML), by name.
    fields: dict[str, str] = Field(min_length=1, max_length=40)
    reason: str = Field(min_length=1, max_length=200)
    # What the owner typed in the flag sheet.
    note: str = Field(default="", max_length=600)
    # The chat about the card the change was asked for in (Ask Claude's Change the card), else none.
    chat: list[CardTurnIn] = Field(default_factory=list, max_length=12)


class SenseSentenceIn(BaseModel):
    ja: str = Field(min_length=1, max_length=500)
    en: str = Field(default="", max_length=500)


class SenseWordIn(BaseModel):
    # WaniKani's subject id.
    id: int
    characters: str = Field(min_length=1, max_length=40)
    # The glosses as a handed-off word's Meaning would list them.
    glosses: list[str] = Field(min_length=1, max_length=wanikani_senses.MAX_GLOSSES)
    sentences: list[SenseSentenceIn] = Field(max_length=wanikani_senses.MAX_SENTENCES)


class SensesIn(BaseModel):
    words: list[SenseWordIn] = Field(max_length=wanikani_senses.MAX_WORDS)


class SensesWordOut(BaseModel):
    id: int
    # One meaning line per sense; with more than one, each sense's example (an index into the word's
    # sentences) and label.
    meanings: list[str]
    sentences: list[int]
    labels: list[str]


class SensesOut(BaseModel):
    # Only the words whose answer passed.
    words: list[SensesWordOut]


class AspectIn(BaseModel):
    # The word's own language, which is not always the one being read: a card from the Polish deck
    # can be studied while Thai is the reading language.
    language: Code
    word: str = Field(min_length=1, max_length=80)
    # The sentence it was read in, so a homograph can be told apart; optional.
    line: str = Field(default="", max_length=400)


def with_own(
    known: dict[str, str],
    item: Any,
    own: dict[str, dict[str, str]],
    lexicon: Checker,
) -> dict[str, str]:
    """`known` with the meanings the sentence (or, for a headword's parts, each part) was asked for
    on top, empty ones left out so they fall back to `known`'s."""
    pieces = (compound_parts(item.text, lexicon) or []) if item.parts else [item.text]
    return {
        **known,
        **{w: m for piece in pieces for w, m in own.get(piece, {}).items() if m},
    }


def router(ctx: AppContext) -> APIRouter:
    routes = APIRouter()
    authed = ctx.authed
    engine = ctx.engine
    mnemonics = ctx.mnemonics
    write_aspect = ctx.write_aspect
    ask_about_card = ctx.ask_about_card
    fix_flagged_card = ctx.fix_flagged_card
    sort_senses = ctx.sort_senses
    keep_failed_cost = ctx.keep_failed_cost

    @routes.post("/api/mnemonics", dependencies=authed)
    async def make_mnemonics(body: MnemonicIn) -> dict[str, list[str]]:
        if mnemonics is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't suggest hints. Write your own"
                " (ANTHROPIC_API_KEY in server/.env turns suggestions on).",
            )
        try:
            hints, used = await mnemonics(
                MnemonicRequest(
                    body.language,
                    body.entry.strip(),
                    body.meaning.strip(),
                    body.transliteration.strip(),
                    body.context.strip(),
                )
            )
        except MnemonicsFailed as e:
            keep_failed_cost("mnemonics", body.language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(
            engine.conn, "mnemonics", body.language, engine.clock(), used.cost_usd()
        )
        return {"hints": hints}

    @routes.post("/api/word-meaning", dependencies=authed)
    async def word_meaning(body: WordMeaningIn) -> dict[str, str | None]:
        """The meaning of a tapped word nothing glosses (Engine.define_word): the kept one, else
        Claude's, asked now. Never writes to Anki or grades a card."""
        try:
            meaning = await engine.define_word(
                body.language, body.word.strip(), body.english.strip()
            )
        except meanings.MeaningsUnavailable as e:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't look up a meaning"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            ) from e
        except meanings.MeaningsFailed as e:
            # What a paid failure cost is already kept by `fill_words`. Not 502, which the app
            # reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        return {"meaning": meaning}

    @routes.post("/api/ask-card", dependencies=authed)
    async def ask_card_route(body: AskCardIn) -> dict[str, str]:
        if ask_about_card is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't answer questions about a card"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            )
        if body.turns[-1].role != "user":
            raise HTTPException(422, "The last turn has to be your question.")
        language = body.language or ""
        try:
            answer, used = await ask_about_card(
                ask_card.CardQuestion(
                    body.language,
                    body.front.strip(),
                    body.back.strip(),
                    body.details.strip(),
                    [ask_card.Turn(t.role, t.content.strip()) for t in body.turns],
                )
            )
        except ask_card.AskCardFailed as e:
            keep_failed_cost("ask_card", language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "ask_card", language, engine.clock(), used.cost_usd())
        return {"answer": answer}

    @routes.post("/api/fix-card", dependencies=authed)
    async def fix_card_route(body: FixCardIn) -> dict[str, Any]:
        if fix_flagged_card is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't suggest a fix for a card"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            )
        if any(len(v) > 8000 for v in body.fields.values()):
            raise HTTPException(422, "A field on this note is too long to send to Claude.")
        language = body.language or ""
        try:
            fix, used = await fix_flagged_card(
                fix_card.FlaggedCard(
                    body.language,
                    body.fields,
                    body.reason.strip(),
                    body.note.strip(),
                    [fix_card.Turn(t.role, t.content.strip()) for t in body.chat],
                )
            )
        except fix_card.FixCardFailed as e:
            keep_failed_cost("fix_card", language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "fix_card", language, engine.clock(), used.cost_usd())
        return {"changes": fix.changes, "explanation": fix.explanation}

    @routes.post("/api/wanikani-meanings", dependencies=authed, response_model=SensesOut)
    async def wanikani_senses_route(body: SensesIn) -> SensesOut:
        if sort_senses is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't write WaniKani's meanings"
                " (ANTHROPIC_API_KEY in server/.env turns it on).",
            )
        words = [
            wanikani_senses.Word(
                w.id,
                w.characters.strip(),
                [g.strip() for g in w.glosses],
                [wanikani_senses.Sentence(s.ja.strip(), s.en.strip()) for s in w.sentences],
            )
            for w in body.words
        ]
        try:
            senses, used = await sort_senses(words)
        except wanikani_senses.SensesFailed as e:
            keep_failed_cost("wanikani_senses", "ja", e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "wanikani_senses", "ja", engine.clock(), used.cost_usd())
        return SensesOut(
            words=[
                SensesWordOut(id=s.id, meanings=s.meanings, sentences=s.sentences, labels=s.labels)
                for s in senses
            ]
        )

    @routes.post("/api/aspect-pair", dependencies=authed)
    async def aspect_pair(body: AspectIn) -> dict[str, Any]:
        language = body.language
        if language not in aspect.ASPECT_LANGUAGES:
            raise HTTPException(422, "Aspect pairs are only suggested for Russian and Polish.")
        if write_aspect is None:
            raise HTTPException(
                503,
                "Claude isn't set up on the server, so it can't suggest an aspect pair"
                " (ANTHROPIC_API_KEY in server/.env turns suggestions on).",
            )
        try:
            pair, used = await write_aspect(
                aspect.AspectRequest(language, body.word.strip(), body.line.strip())
            )
        except aspect.AspectFailed as e:
            keep_failed_cost("aspect", language, e.usage)
            # Not 502, which the app reads as Caddy's "Reading and listening isn't running".
            raise HTTPException(503, str(e)) from e
        store.save_call_cost(engine.conn, "aspect", language, engine.clock(), used.cost_usd())
        return pair.as_json()

    @routes.post("/api/conjugations", dependencies=authed)
    def conjugations(body: ConjugationsIn) -> dict[str, list[list[str] | None]]:
        """Each Japanese verb's lines for its Forms field (conjugation.form_lines), or None for an
        Entry that isn't a verb in its dictionary form: the MCP's fill_forms asks here."""
        return {"forms": [conjugation.form_lines(v.entry, v.reading) for v in body.verbs]}

    @routes.post("/api/pronunciations", dependencies=authed)
    async def pronunciations(body: PronunciationsIn) -> PronunciationsOut:
        """Each entry's IPA and where it's from (ipa.SOURCE_*), or None when there is none to show (a
        phrase, a word the table lacks, a Thai compound whose parts don't agree with its
        romanization): the MCP's fill_pronunciation asks here. It asks Claude for a word's IPA only
        when `ask_claude` is set, and then only for a single word the tables lack, once (ai_ipa.py);
        `claude` says how that went: "not asked", "ok", "off" (no key on the server) or "failed"."""

        def lookup(e: PronunciationIn) -> tuple[str, str] | None:
            return ipa_of_entry(e.entry, e.language, e.reading, engine.ai_ipa(e.language))

        results = [lookup(e) for e in body.entries]
        claude: Literal["not asked", "ok", "off", "failed"] = "not asked"
        if body.ask_claude:
            claude = "ok"
            for language in {e.language for e in body.entries}:
                wanted = [
                    ai_ipa.Wanted(e.entry.strip(), e.line.strip() or e.entry.strip())
                    for e, found in zip(body.entries, results, strict=True)
                    if e.language == language
                    and found is None
                    and is_word(e.entry)
                    and " " not in e.entry.strip()
                    and not any(c.isdigit() for c in e.entry)
                ]
                outcome = await engine.fill_entry_ipa(language, wanted)
                if outcome != "ok":
                    claude = outcome
            results = [lookup(e) for e in body.entries]
        return PronunciationsOut(
            pronunciations=[
                PronunciationOut(ipa=r[0], source=r[1]) if r else None for r in results
            ],
            claude=claude,
        )

    @routes.post("/api/reading-lines", dependencies=authed)
    async def reading_lines_route(body: ReadingLinesIn) -> dict[str, Any]:
        """Lines from texts read that use each word, for a card's answer side. Never writes to Anki
        or grades a card: it only reads the snapshot of the deck and the texts read."""
        _, lexicon = engine.snapshot(body.language)
        found = reading_lines.find(
            body.words, store.finished_texts(engine.conn, body.language), lexicon
        )
        return {
            "lines": {
                word: [
                    {
                        "text_id": ln.text_id,
                        "title": ln.title,
                        "line": ln.line,
                        "english": ln.english,
                        "word": ln.word,
                    }
                    for ln in lines
                ]
                for word, lines in found.items()
            }
        }

    @routes.post("/api/glosses", dependencies=authed)
    async def glosses(body: GlossesIn, background: BackgroundTasks) -> dict[str, Any]:
        """Never writes to Anki or grades a card: it only reads the snapshot of the deck."""
        language = body.language
        entries, lexicon = engine.snapshot(language)
        # A headword's parts are asked about one by one, as the words of a sentence are: with the
        # headword's meaning as the English, which tells Claude what ความ does in ความคิด.
        sentences = [
            (piece, s.english)
            for s in body.sentences
            for piece in ((compound_parts(s.text, lexicon) or []) if s.parts else [s.text])
        ]

        async def after() -> None:
            await engine.refresh_lexicon(language)
            await engine.fill_sentence_meanings(sentences, language)
            await engine.fill_sentence_forms(
                [(s.text, s.english) for s in body.sentences if not s.parts], language
            )

        background.add_task(after)
        if not entries:
            return {"ready": False, "sentences": []}
        known = engine.meanings(language)
        # What each sentence was asked about for itself wins over the language's first-kept meaning.
        own = store.sentence_meanings(engine.conn, language, [piece for piece, _ in sentences])
        translits = {e.text: e.translit for e in entries if e.translit}
        ai_ipa = engine.ai_ipa(language)
        picked = store.sentence_forms(engine.conn, language, [s.text for s in body.sentences])
        return {
            "ready": True,
            "sentences": [
                render_parts(s.text, lexicon, with_own(known, s, own, lexicon), translits, ai_ipa)
                if s.parts
                else render_sentence(
                    s.text,
                    lexicon,
                    with_own(known, s, own, lexicon),
                    translits,
                    ai_ipa,
                    picked.get(s.text),
                    language,
                )
                for s in body.sentences
            ],
        }

    return routes
