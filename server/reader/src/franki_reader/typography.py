"""How each language writes its quotations, sentence marks and titles, applied to every line, choice
and recap a text's writer returns (docs/read-and-listen/architecture.md, Generation and coverage).

The model writes punctuation the English way in every language now and then: a comma or a period
inside a closing quotation mark, no dash before "she said" in Russian, a Thai title with a space
between each word. Each has one right form, so code puts it right (`written`, `close_up_title`,
`with_that`) instead of sending the draft back for it, which costs another draft.

Everything here works on a line as the model writes it: `|` between words, `*` around a practice
word, `~` around a name.
"""

import re
from collections.abc import Callable

from franki_reader.languages import Code

# The pair of marks each language's own books put around what someone says (Mexican Spanish, as the
# owner's texts are written, uses the curly pair). Every opening mark is one `cast.quote_spans` reads.
QUOTATION_MARKS: dict[Code, str] = {
    "th": "“ ”",
    "es": "“ ”",
    "de": "„ “",
    "fr": "« »",
    "ru": "« »",
    "el": "« »",
    "pl": "„ ”",
    "nb": "« »",
    "ja": "「 」",
    "en": "“ ”",
    "tok": "“ ”",
}

# A sentence-ending period goes after a closing quotation mark, never before it, in these languages
# (Russian «Иду домой»., Spanish «Voy a casa»., Polish „Idę do domu”.), with the closing marks they
# use. The model put it inside, English-style, in most Russian lines that ended on a quotation.
_PERIOD_AFTER_QUOTE: dict[str, str] = {"ru": "»", "es": "»”", "pl": "”"}

# The comma before "she said" goes after the closing mark everywhere but in English («Jeg er her»,
# sier hun; „Ich komme“, sagt sie), with the closing marks each uses.
_COMMA_AFTER_QUOTE: dict[str, str] = {
    "es": "»”",
    "de": "“",
    "fr": "»",
    "ru": "»",
    "el": "»",
    "pl": "”",
    "nb": "»",
}

# Russian and Polish put a dash between a quotation that opens a sentence and the words saying who
# spoke («Иду», — говорит Аня. „Idę” – mówi Ania.): the dash, the marks, and the comma before it,
# which Polish leaves out.
_DASH_AFTER_QUOTE: dict[str, tuple[str, str, str, str]] = {
    "ru": ("—", "«", "»", ","),
    "pl": ("–", "„", "”", ""),
}

# Japanese is written with full-width ！ and ？. The model sometimes wrote the ASCII ones, which
# showed as a narrow mark pressed against the next word (もう何もするな!大きい音が出るよ).
_FULL_WIDTH = str.maketrans({"!": "！", "?": "？"})

# French puts a space inside « » and before ! ? ; and :, one a line never breaks at, so a mark isn't left
# to start the next line: a narrow one before ! ? and ;, a full one inside « » and before a colon.
_NARROW, _FULL = "\u202f", "\u00a0"
_GAP = rf"[ |{_FULL}{_NARROW}]*"
_FRENCH_BEFORE = re.compile(rf"(?<=[^\s|«!?]){_GAP}([!?;:]+)(?!\d)")
_FRENCH_INSIDE = re.compile(rf"(«){_GAP}|{_GAP}(»)")

# The Thai verbs that report speech, and so take ว่า before the quotation: พูดว่า “...”. Not เรียก,
# whose เรียกว่า means "is called".
_THAI_SAYING = frozenset({"พูด", "ถาม", "ตอบ", "บอก", "ตะโกน", "กระซิบ"})

_THAI = re.compile(r"[ก-๛]")


def written(text: str, language: Code) -> str:
    """A line as the model wrote it, with its punctuation the way `language` writes it."""
    if language == "fr":
        text = _FRENCH_INSIDE.sub(r"\1\2", text)  # so a comma left inside is found beside its mark
    text = period_after_quote(text, language)
    text = comma_after_quote(text, language)
    text = dash_after_quote(text, language)
    if language == "th":
        text = with_that(text.replace("«", "“").replace("»", "”"))
    return french_spaces(full_width_marks(text, language), language)


def period_after_quote(text: str, language: Code) -> str:
    """`text` with a period written just inside a closing quotation mark moved after it, in a
    language that puts it there. An ellipsis (… or ...) stays inside, as it belongs to the quote."""
    marks = _PERIOD_AFTER_QUOTE.get(language)
    if not marks:
        return text
    return re.sub(rf"(?<![.…])\.([{marks}])", r"\1.", text)


def comma_after_quote(text: str, language: Code) -> str:
    """`text` with a comma written just inside a closing quotation mark moved after it, in every
    language but English."""
    marks = _COMMA_AFTER_QUOTE.get(language)
    return re.sub(rf",([{marks}])", r"\1,", text) if marks else text


def dash_after_quote(text: str, language: Code) -> str:
    """`text` with the dash Russian and Polish put after a quotation that opens a sentence, before
    who said it. Only where the quotation ends on a mark or a comma and the words after it start in
    lower case, as those do: a new sentence («Иди!» Аня ушла.), a name in quotation marks («Метро»
    закрыто.) and a quotation inside a sentence (Он сказал «да» и ушёл.) have no dash."""
    if language not in _DASH_AFTER_QUOTE:
        return text
    dash, opening, closing, comma = _DASH_AFTER_QUOTE[language]
    return re.sub(
        rf"(?P<quote>(?:^|(?<=[.!?…][ |])){opening}[^{closing}]*{closing})"
        rf"(?:,|(?<=[.!?…]{closing}))"
        r"(?P<gap>[ |])(?=[~*]*[a-zа-яёąćęłńóśźż])",
        lambda m: f"{m['quote']}{_tag_comma(m['quote'], comma)}{m['gap']}{dash}{m['gap']}",
        text,
    )


def _tag_comma(quote: str, comma: str) -> str:
    """The comma after a quotation that has no mark of its own: «Иду», — but «Идёшь?» —."""
    return "" if quote[-2:-1] in "?!…." else comma


def full_width_marks(text: str, language: Code) -> str:
    """`text` with `!` and `?` written full-width, in Japanese. Other languages are left as written."""
    return text.translate(_FULL_WIDTH) if language == "ja" else text


def french_spaces(text: str, language: Code) -> str:
    """French `text` with its spaces inside « » and before ! ? ; and : («Où est-il?» is « Où est-il ? »),
    whether the model wrote none, plain ones or a `|`. A colon in a time (10:30) has none, and marks
    side by side (?!) take one between them. Other languages are left as written."""
    if language != "fr":
        return text
    text = _FRENCH_BEFORE.sub(lambda m: (_FULL if m[1][0] == ":" else _NARROW) + m[1], text)
    return _FRENCH_INSIDE.sub(lambda m: f"«{_FULL}" if m[1] else f"{_FULL}»", text)


def with_that(text: str) -> str:
    """A Thai line with ว่า before each quotation a verb of saying opens: ถามแม่ว่า “...”, never
    ถามแม่ “...”, which reads as notes for a script. The verb is the last word before the quotation,
    or the one before that (who was asked, or how it was said).

    Right after a quotation nothing introduced, the verb says who spoke that one, not the next: “ไป
    ไหม” ฝนถาม “ไป” is Fon's question and somebody else's answer, and ฝนถามว่า “ไป” gave her both."""
    pieces = re.split(
        r"(“[^”]*”)", text
    )  # quotations at the odd places, the narrator's words between
    introduced = True
    for i in range(1, len(pieces), 2):
        before = pieces[i - 1].strip(" |")
        phrases = before.split(" ")
        if not before or (not introduced and len(phrases) == 1):
            introduced = False
            continue
        introduced = True
        words = [w.strip("*~") for w in phrases[-1].split("|") if w.strip("*~")]
        verb = next((n for n in range(len(words))[-2:] if words[n] in _THAI_SAYING), None)
        if verb is None or words[-1] in ("ว่า", "แล้ว") or words[max(verb - 1, 0)] == "ไม่":
            continue
        pieces[i - 1] = pieces[i - 1].rstrip(" |") + "|ว่า "
    return "".join(pieces)


def close_up_title(title: str, language: Code, segment: Callable[[str], list[str]]) -> str:
    """A Thai title with the spaces between its words closed up (แกง ที่ แม่ ชอบ is แกงที่แม่ชอบ). Thai
    puts a space only between clauses, so one stays where there is more than one word on either
    side, and beside a number or another alphabet."""
    if language != "th":
        return title
    pieces = title.split()
    out = pieces[:1]
    single = [
        bool(_THAI.match(p)) and len([w for w in segment(p) if w.strip()]) == 1 for p in pieces
    ]
    for i, piece in enumerate(pieces[1:], 1):
        if single[i - 1] and single[i]:
            out[-1] += piece
        else:
            out.append(piece)
    return " ".join(out)
