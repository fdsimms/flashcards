"""
Which of a verb's forms are irregular: the ones a learner can't make from the verb's infinitive and the endings most
verbs like it take, so Franki's verb cards ask them (src/core/forms.ts reads the mark, `WordForm.irregular`).

A form is marked in the Forms field by wrapping its answer in `<span class="irregular">`: an app built before the mark
existed reads a field through `htmlToText`, which drops the tag, so it sees the same line as before.

What's regular is learned from UniMorph's file for the language, not written by hand. Each verb's form for a line
("preterite · yo") is compared with its infinitive's last one to four letters (its ending, "ar", "car"): with the
ending taken off, what's added in its place (esperar: esper + é). Verbs are grouped by ending, longest first, and a
form is regular when what it adds is what at least `SHARE` of the verbs with that ending add, in the longest ending
with `MIN_CLASS` verbs or more. A form whose stem changes (pienso for pensar, ging for gehen) adds nothing to the
stem and is irregular unless many verbs share that exact form. A verb made from another by a prefix (mantener from
tener, ausgehen from gehen) is left out of the counts, so a family of one irregular verb can't make itself regular.

Accents and other marks are compared without them (αγόρασα and αγοράζω share their stem), and of a form written two
ways ("λέω, λέγω", "esperase / esperara") the first is compared. German moves a separable prefix back (stehe auf
compares as aufstehe) and its participle's ge- is taken out (gemacht as macht). A form that is the infinitive itself
(Russian's буду идти) is regular: it's the same for every verb.

Japanese verbs come from Read & Listen's server, whose conjugation is by type, so the few verbs whose forms aren't
the type's are listed by hand (`JAPANESE_IRREGULAR`).
"""

from __future__ import annotations

import os
import re
import unicodedata
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field

# Verbs an ending needs before its forms say what's regular, and the share of them a form's ending needs.
MIN_CLASS = 30
SHARE = 0.2
LONGEST_ENDING = 4

MARK_OPEN = '<span class="irregular">'
MARK_CLOSE = "</span>"
_MARKED = re.compile(r'<span class="irregular">(.*?)</span>', re.S)
VERBISH = frozenset({"V", "V.PTCP", "V.CVB"})

# Japanese verbs whose forms aren't their conjugation type's, by Entry: every form of する and 来る, 行く's te-form and
# plain past (行って, 行った), and ある's plain negatives (ない, なかった).
_ALL = None
JAPANESE_IRREGULAR: dict[str, frozenset[str] | None] = {
    "する": _ALL, "来る": _ALL, "くる": _ALL,
    "行く": frozenset({"te-form · plain", "past · plain"}), "いく": frozenset({"te-form · plain", "past · plain"}),
    "ある": frozenset({"negative · plain", "negative · plain past"}),
}


def mark(answer: str) -> str:
    return f"{MARK_OPEN}{answer}{MARK_CLOSE}"


def is_marked(line: str) -> bool:
    return bool(_MARKED.search(line))


def _fold(text: str) -> str:
    """Lowercase, without accents and other marks."""
    return "".join(c for c in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(c))


def _token(lemma: str, answer: str, separable: bool) -> str:
    """The word of an answer that is the verb's form: of "me vengo", "θα γράψω" or "erhole mich", the one that starts most like the verb."""
    first = re.split(r"\s*(?:/|,)\s*", answer.strip())[0]
    words = _fold(first).split()
    if not words:
        return ""
    if separable and len(words) > 1 and lemma.startswith(words[-1]):
        words = [words[-1] + words[0], *words[1:-1]]
    return max(words, key=lambda w: len(os.path.commonprefix([lemma, w])))


def _script(lemma: str, token: str, k: int, ge: bool) -> tuple[str, str]:
    """What the form puts in place of the infinitive's last `k` letters, or ("*", form) when it doesn't keep the rest."""
    stem, ending = lemma[:-k], lemma[-k:]
    if ge and not token.startswith(stem) and "ge" in token and token.replace("ge", "", 1).startswith(stem):
        token = token.replace("ge", "", 1)
    return (ending, token[len(stem):]) if token.startswith(stem) else ("*", token)


def _derived(lemma: str, lemmas: set[str]) -> bool:
    """Whether a verb is another one with a prefix put on (mantener: tener)."""
    return any(lemma[j:] in lemmas for j in range(2, len(lemma) - 3))


@dataclass
class Analogy:
    """What forms the verbs of each ending take, line by line, learned from a language's UniMorph forms."""

    separable: bool = False
    counts: dict[tuple[str, str], Counter[tuple[str, str]]] = field(default_factory=dict)

    @staticmethod
    def build(rows: list[tuple[str, frozenset[str]]], lines: Iterable[tuple[str, str, frozenset[str]]],
              prefer: Callable[[list[str]], str], separable: bool = False) -> Analogy:
        """
        `rows` are the Forms field's lines as (key, UniMorph features), each verb's form for one chosen as `form_lines`
        chooses it: all of the row's features and the fewest others, `prefer` among ties.
        """
        matching: dict[frozenset[str], list[tuple[int, int]]] = {}
        best: dict[str, dict[int, tuple[int, list[str]]]] = {}
        for lemma, form, features in lines:
            found = matching.get(features)
            if found is None:
                found = matching[features] = ([(i, len(features - f)) for i, (_, f) in enumerate(rows) if f <= features]
                                              if features & VERBISH else [])
            for i, extra in found:
                cur = best.setdefault(lemma, {}).get(i)
                if cur is None or extra < cur[0]:
                    best[lemma][i] = (extra, [form])
                elif extra == cur[0]:
                    cur[1].append(form)
        analogy = Analogy(separable)
        lemmas = {_fold(lemma) for lemma in best}
        for lemma, chosen in best.items():
            folded = _fold(lemma)
            if _derived(folded, lemmas):
                continue
            for i, (_, forms) in chosen.items():
                token = _token(folded, prefer(forms), separable)
                for k in range(1, LONGEST_ENDING + 1):
                    if len(folded) > k:
                        analogy.counts.setdefault((rows[i][0], folded[-k:]), Counter())[_script(folded, token, k, separable)] += 1
        return analogy

    def irregular(self, key: str, lemma: str, answer: str) -> bool:
        """Whether a verb's form for a line can't be made from its infinitive as most verbs of its ending make theirs."""
        folded = _fold(lemma)
        token = _token(folded, answer, self.separable)
        if not token or token == folded:
            return False
        for k in range(LONGEST_ENDING, 0, -1):
            if len(folded) <= k:
                continue
            seen = self.counts.get((key, folded[-k:]))
            if seen and sum(seen.values()) >= MIN_CLASS:
                return seen[_script(folded, token, k, self.separable)] < SHARE * sum(seen.values())
        return False  # an ending too rare to say: left unmarked


def _split(line: str) -> tuple[str, str] | None:
    """A Forms line as its key ("preterite · yo") and its answer, or None for a line in a shape of its own."""
    key, colon, answer = line.partition(": ")
    return (key.strip(), answer.strip()) if colon and " · " in key and answer.strip() else None


def marked_lines(lines: list[str], irregular: Callable[[str, str], bool]) -> list[str]:
    """`lines` with each irregular form's answer marked; a line already marked, or in a shape of its own, as it is."""
    out = []
    for line in lines:
        parts = _split(line)
        if parts is None or is_marked(line) or not irregular(*parts):
            out.append(line)
        else:
            out.append(f"{parts[0]}: {mark(parts[1])}")
    return out


def japanese_irregular(entry: str) -> Callable[[str, str], bool]:
    """Which lines of a Japanese verb's Forms field are irregular (`JAPANESE_IRREGULAR`), by its Entry."""
    word = re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()
    if word not in JAPANESE_IRREGULAR:
        return lambda _key, _answer: False
    keys = JAPANESE_IRREGULAR[word]
    return lambda key, _answer: keys is None or key in keys
