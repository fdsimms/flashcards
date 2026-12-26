"""The languages texts can be written in, and what differs between them (docs/read-and-listen/architecture.md,
Languages): the Anki deck (a setting, defaulting to the owner's decks), the voices, how a line is
written, and how known words are counted.

Thai counts only deck words as known, segmented with the deck as the dictionary (coverage.py).
Japanese is split into words by Sudachi and matched by dictionary form (japanese.py). Every other
language is written with spaces and matched by lemma (spaced.py). Every language but Thai counts
its studied deck words plus as many of its most common words as the `common` setting says, since
most of the owner's decks hold advanced words, not everyday ones; Japanese also counts the
vocabulary learned in WaniKani (wanikani.py).
"""

import re
from dataclasses import dataclass, field, replace
from typing import Literal

from franki_speech import locale_of

Code = Literal["th", "es", "de", "fr", "ru", "el", "pl", "nb", "ja", "en", "tok"]

# Languages kept out of what the app is shown, for a build of the app from before they were added
# (its language table has no entry for them, and the Read & Listen screen crashes on one). Empty
# now: the owner's build has them all, and builds since skip a language they don't know instead of
# crashing. A language added later goes here until the owner's phone has a build with it.
HIDDEN_LANGUAGES: frozenset[Code] = frozenset()

# How many of a language's most common words can be counted as known (the `common` setting).
CommonCount = Literal[0, 250, 500, 1000, 2000, 3000, 5000, 10000]

# The languages with a course in the app (`COURSES` in src/tools/courses.ts, which a test there
# compares with this): their grammar points follow the learner's grammar cards (store.py, Grammar).
COURSE_LANGUAGES: frozenset[Code] = frozenset(
    {"de", "el", "es", "fr", "ja", "nb", "pl", "ru", "th"}
)

# A speaker is a man or a woman. Each language has a voice for each, and a second of each for a
# dialogue between two men or two women (gender.py picks which one speaks).
Gender = Literal["male", "female"]
VoiceSlot = Literal["male", "male2", "female", "female2"]
VOICE_SLOTS: tuple[VoiceSlot, ...] = ("male", "male2", "female", "female2")


@dataclass(frozen=True)
class Language:
    code: Code
    name: str  # in English, as the prompt and the app say it
    # The deck whose notes are the word list. A setting (`decks` in store.Settings) can name
    # another; `with_deck` makes the language with it.
    deck: str
    # VoiceSlot -> Azure voice. A slot left out reads in the same gender's first voice, as a
    # language with only one voice of a gender has to (gender.py).
    voices: dict[str, str] = field(default_factory=dict)
    # Written with spaces between words. Thai isn't: its spaces mark clause breaks (coverage.parse_line).
    # Nor is Japanese, which has none.
    spaced: bool = False
    # Subdecks of the deck whose notes aren't vocabulary, by their name under it.
    skip: tuple[str, ...] = ()
    # How many of the language's most common words count as known by default (COMMON_CHOICES).
    # Thai has no list: only its deck counts.
    common: int = 0
    # What the prompt says about which variety to write, if anything.
    variety: str = ""
    # A line as the model writes it, for the prompt (every language but Thai).
    example: str = ""
    # How the prompt says to split a line into words (every language but Thai).
    writing: str = "put | between words instead of spaces, keep punctuation on its word"
    # The note field holding a word's pronunciation, shown behind the reader's reveal.
    translit_field: str = "Transliteration"
    # Its common words are a short list that always counts in full (data/<code>_common.txt), so the
    # `common` setting doesn't apply and the list ranks nothing.
    common_fixed: bool = False
    # Whether its daily reading task is on until the learner turns it on (read_plan.default_mode).
    # Toki Pona's isn't: a language never read goes first in the rotation, so it would appear at once.
    rotates_by_default: bool = True
    # Whether simplemma has the language. One without it (Toki Pona, which has no inflection to
    # undo either) is compared as written.
    lemmatizes: bool = True
    # A girl's, a boy's and a pet's name that fit the language, for the prompt's examples, so no
    # language is shown another's names (and writes them back).
    names: tuple[str, str, str] = ("Anna", "Luca", "Rex")
    # What a text in the language most often gets wrong, for the prompt: where its case, agreement or
    # articles are easy to leave out.
    traps: str = ""

    @property
    def locale(self) -> str:
        """The locale its texts are written in, as its own voices speak it (th-TH, es-MX): what a
        Multilingual voice chosen for it is told to read them as (franki_speech's `ssml`). Empty for
        a language with no voices."""
        return locale_of(next(iter(self.voices.values()))) if self.voices else ""

    @property
    def speaks(self) -> bool:
        """Whether it has voices. A language without them (Toki Pona) is read, not heard: its
        texts are written and glossed as any other's, and nothing is recorded."""
        return bool(self.voices)

    @property
    def counts_common(self) -> bool:
        """Whether some of its most common words count as known (data/<code>_common.txt). Thai's
        list (data/th_common.txt) only ranks words for the popup (frequency.py): only its deck
        counts as known."""
        return self.code != "th"

    @property
    def writes_rare_words(self) -> bool:
        """Whether Suggested words has Claude write rare words (rare_words.py) instead of offering
        the language's most common ones. English does: its list is everyday words (kidnap, refund),
        and its deck holds only the words a well-read native speaker doesn't know."""
        return self.code == "en"

    @property
    def suggests_common(self) -> bool:
        """Whether Suggested words offers the language's most common words the deck lacks."""
        return not self.writes_rare_words

    @property
    def notes_query(self) -> str:
        """Anki's search for the word list: the deck and its subdecks, less the ones skipped."""
        deck = _escape(self.deck)
        return " ".join([f'"deck:{deck}"', *(f'-"deck:{deck}::{_escape(s)}"' for s in self.skip)])


def _escape(name: str) -> str:
    """A deck name as Anki's search reads it literally: `*` and `_` are wildcards there, and `"` and
    `\\` would end or escape the quoted term. Matches what Anki's own `build_search_string` writes
    for a deck (checked in test_lexicon.py), so a chosen deck named a_b doesn't also read axb."""
    return re.sub(r'([\\*_"])', r"\\\1", name)


_THAI_DECK = "👅 Languages::🐘 ภาษาไทย"
_LANGUAGES = "👅 Languages::"

LANGUAGES: dict[Code, Language] = {
    "th": Language(
        code="th",
        name="Thai",
        deck=_THAI_DECK,
        # Azure's standard Thai voices have one man's and two women's.
        voices={
            "male": "th-TH-NiwatNeural",
            "female": "th-TH-PremwadeeNeural",
            "female2": "th-TH-AcharaNeural",
        },
        # The Thai consonant classes: letters, not words.
        skip=("🏛 Consonant Classes",),
    ),
    "es": Language(
        code="es",
        name="Spanish",
        deck=_LANGUAGES + "🌮 Español",
        # Mexican Spanish, as the owner chose (26 October 2026).
        voices={
            "male": "es-MX-JorgeNeural",
            "male2": "es-MX-CecilioNeural",
            "female": "es-MX-DaliaNeural",
            "female2": "es-MX-BeatrizNeural",
        },
        spaced=True,
        example="¿Lograron|*mantener|a|raya*|al|enemigo?",
        common=10000,
        variety="Write Mexican Spanish: ustedes, never vosotros.",
        names=("Lucía", "Pablo", "Canelo"),
        traps="nouns, articles and adjectives agree in gender and number; al and del; ser or estar; the subjunctive where it is needed.",
    ),
    # Added on 12 November 2026, by the owner's decision. Each default `common` is a first guess at
    # the owner's level from the deck, to be moved on the topics screen: Polish's deck is a
    # beginner's (its 250 most common words, mostly the small ones); German, French, Russian and
    # Greek hold advanced words; Norwegian's are everyday ones.
    "de": Language(
        code="de",
        name="German",
        deck=_LANGUAGES + "🥨 Deutsch",
        voices={
            "male": "de-DE-ConradNeural",
            "male2": "de-DE-BerndNeural",
            "female": "de-DE-KatjaNeural",
            "female2": "de-DE-AmalaNeural",
        },
        spaced=True,
        example="Hast|du|dich|in|sie|*verliebt*?",
        common=3000,
        names=("Anna", "Jonas", "Bello"),
        traps="the case of the article and adjective ending after every preposition and verb (mit dem Freund, für den Hund); the verb second in a main clause and last in a subordinate one; each noun's gender.",
    ),
    "fr": Language(
        code="fr",
        name="French",
        deck=_LANGUAGES + "🥐 Français",
        voices={
            "male": "fr-FR-HenriNeural",
            "male2": "fr-FR-AlainNeural",
            "female": "fr-FR-DeniseNeural",
            "female2": "fr-FR-BrigitteNeural",
        },
        spaced=True,
        example="Il|a|enfin|*craché|le|morceau*.",
        common=3000,
        names=("Camille", "Luc", "Milo"),
        traps="nouns, adjectives and past participles agree in gender and number; au, du and des; elision (l', j'); the partitive (du pain).",
    ),
    "ru": Language(
        code="ru",
        name="Russian",
        deck=_LANGUAGES + "🐻 Русский",
        voices={
            "male": "ru-RU-DmitryNeural",
            "female": "ru-RU-SvetlanaNeural",
            "female2": "ru-RU-DariyaNeural",
        },
        spaced=True,
        example="Он|*нехотя*|открыл|дверь.",
        common=3000,
        variety="Write ё where it belongs, as a learner's text does.",
        names=("Аня", "Иван", "Шарик"),
        traps="the case after every preposition and verb (с братом, для неё); gender and number agreement; after a number, 2 to 4 take the genitive singular and 5 and above the genitive plural.",
    ),
    "el": Language(
        code="el",
        name="Greek",
        deck=_LANGUAGES + "🏝️ Ελληνικά",
        voices={"male": "el-GR-NestorasNeural", "female": "el-GR-AthinaNeural"},
        spaced=True,
        example="Γιατί|*φοβάσαι*|το|σκοτάδι;",
        common=3000,
        variety="Write Modern Greek, with accents (monotonic).",
        names=("Ελένη", "Νίκος", "Μπόμπι"),
        traps="the case after every preposition and verb; the article agrees with its noun in gender, number and case; the accent mark.",
    ),
    "pl": Language(
        code="pl",
        name="Polish",
        deck=_LANGUAGES + "💈 Polski",
        voices={
            "male": "pl-PL-MarekNeural",
            "female": "pl-PL-ZofiaNeural",
            "female2": "pl-PL-AgnieszkaNeural",
        },
        spaced=True,
        example="Ta|kobieta|*je*|zupę.",
        # Its subdecks drill verb endings, cases and verb government, not words.
        common=250,
        skip=("🔤 Odmiana Polski", "🔤 Przypadki Polski", "🔤 Rekcja Polski"),
        names=("Kasia", "Marek", "Burek"),
        traps="the case after every preposition and verb (z kotem, dla niego); gender and number agreement of nouns, adjectives and verbs; after a number, 2 to 4 take the nominative plural and 5 and above the genitive plural.",
    ),
    "nb": Language(
        code="nb",
        name="Norwegian",
        deck=_LANGUAGES + "🐟 Norsk",
        voices={
            "male": "nb-NO-FinnNeural",
            "female": "nb-NO-PernilleNeural",
            "female2": "nb-NO-IselinNeural",
        },
        spaced=True,
        example="Jeg|må|*skynde|meg*!",
        common=1000,
        variety="Write Bokmål.",
        names=("Ingrid", "Ola", "Fido"),
        traps="the definite suffix (-en, -a or -et); adjectives agree with the noun's gender and number; the verb second in a main clause.",
    ),
    # Added on 13 November 2026, by the owner's decision. The deck holds intermediate words, and
    # WaniKani's words count too, so 2,000 common words is a first guess at the owner's level.
    "ja": Language(
        code="ja",
        name="Japanese",
        deck=_LANGUAGES + "🍥 日本語",
        voices={
            "male": "ja-JP-KeitaNeural",
            "male2": "ja-JP-DaichiNeural",
            "female": "ja-JP-NanamiNeural",
            "female2": "ja-JP-AoiNeural",
        },
        example="明日|は|*劇団*|の|公演|を|見|に|行く|よ。",
        writing=(
            "put | between words and never a space, since Japanese is written without them, "
            "keep punctuation on its word, and use the full-width marks 。、！？ and 「」, never "
            "the ASCII ! and ?"
        ),
        common=2000,
        variety=(
            "Write standard Japanese, with kanji wherever a native speaker would use them and kana "
            "elsewhere, never romaji: the learner's app shows each word's reading."
        ),
        # The owner's Japanese notes keep the reading in KanaReading, not Transliteration.
        translit_field="KanaReading",
        names=("Yuki", "Ken", "Pochi"),
    ),
    # Added on 13 November 2026, by the owner's request: texts written around the deck's rare
    # words (chiliastic, velleity), to read them in use. The deck is the learner's own words, and
    # `common` counts the everyday ones as known.
    "en": Language(
        code="en",
        name="English",
        deck=_LANGUAGES + "🗽 English",
        voices={
            "male": "en-US-GuyNeural",
            "male2": "en-US-DavisNeural",
            "female": "en-US-JennyNeural",
            "female2": "en-US-AriaNeural",
        },
        spaced=True,
        example="She|felt|a|*velleity*|to|leave.",
        # The deck holds rare words and no everyday ones, so the common words carry the text.
        common=5000,
        variety=(
            'Write American English. The learner reads English already, so in "english" give the '
            'line in plainer words (a paraphrase, not a copy of the line), and in "glosses" give a '
            "short definition or synonym."
        ),
    ),
    # Added on 24 November 2026, by the owner's request, to gloss the example sentences of its deck
    # (136 words, Lipu Linku's jan Lakuse list), and on 27 November 2026 to be read as well. Toki Pona
    # has no Azure voice, so its texts are never recorded (`speaks`). It has no lemmatizer (no
    # inflection to undo) and no frequency list, so what counts as known besides the deck is its
    # particles and a few other function words (data/tok_common.txt), all of them.
    "tok": Language(
        code="tok",
        name="Toki Pona",
        deck=_LANGUAGES + "🙂 toki pona",
        spaced=True,
        example="jan|li|*lukin*|e|mi.",
        common=100,  # more than the list holds: all of it counts
        common_fixed=True,
        lemmatizes=False,
        rotates_by_default=False,
    ),
}


# The form a word is written in as a deck Entry, which a dictionary lists it under, for a prompt that
# asks Claude for a word to note: a typed or suggested form (ταξιδέψουμε, hablé) is noted as the word
# it's a form of. Greek has no infinitive, so a verb's is the first person singular of the present.
# Thai and Toki Pona don't inflect, so their words are noted as written.
_INFINITIVE = "a verb in the infinitive, a noun in the nominative singular, an adjective in the masculine singular"
CITATION_FORMS: dict[Code, str] = {
    "es": "a verb in the infinitive (hablar, not hablé), a noun in the singular, an adjective in the masculine singular",
    "fr": "a verb in the infinitive (parler, not parlons), a noun in the singular, an adjective in the masculine singular",
    "de": "a verb in the infinitive with a separable prefix attached (abwerfen, not warf ab), a noun in the "
    "nominative singular, an adjective uninflected",
    "ru": _INFINITIVE + " (говорить, not говорю)",
    "pl": _INFINITIVE + " (mówić, not mówię)",
    "el": "a verb in the first person singular of the present, since Greek has no infinitive (ταξιδεύω, "
    "not ταξιδέψουμε or ταξίδεψα), a noun in the nominative singular, an adjective in the masculine "
    "nominative singular",
    "nb": "a verb in the infinitive without å (snakke, not snakket), a noun in the indefinite singular, an "
    "adjective in its basic form",
    "ja": "a verb or adjective in its dictionary form (食べる, not 食べました)",
    "en": "a verb in its base form (run, not ran), a noun in the singular",
}


def citation_form(code: Code) -> str:
    """How a prompt asks for a word in `code` as a deck Entry is written: in its dictionary form, the
    way CITATION_FORMS spells out for a language that inflects."""
    forms = CITATION_FORMS.get(code)
    return f"its dictionary form: {forms}" if forms else "its dictionary form"


# The languages with voices: where voices, casts and recordings apply.
SPEAKING_LANGUAGES: dict[Code, Language] = {
    code: info for code, info in LANGUAGES.items() if info.speaks
}


def speech_locale(language: str) -> str | None:
    """A text's language as the speech client takes it, a locale: a language here by its code
    ("ja") is its own (ja-JP), and a locale ("th-TH", "th_TH") is passed on for the client to read
    or refuse. Any other bare code ("ko") has no region to name, so it's None, and a Multilingual
    voice guesses the language as it did before the language was sent."""
    code = language.strip().replace("_", "-")
    for known in LANGUAGES.values():
        if known.code == code.lower():
            return known.locale
    return code if "-" in code else None


def with_deck(code: Code, deck: str | None) -> Language:
    """The language, reading its word list from `deck` when one is chosen (the decks setting)."""
    language = LANGUAGES[code]
    return replace(language, deck=deck) if deck else language
