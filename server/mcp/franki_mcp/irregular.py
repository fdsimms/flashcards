"""
Which of a verb's forms are irregular: the ones a learner can't make from the verb's infinitive and the endings most
verbs like it take, so Franki's verb cards ask them (src/core/forms.ts reads the mark, `WordForm.irregular`).

A form is marked in the Forms field by wrapping its answer in `<span class="irregular">`: an app built before the mark
existed reads a field through `htmlToText`, which drops the tag, so it sees the same line as before.

A form the learner has decided isn't to be asked (a plural of a mass noun, мяса) is wrapped in `<span class="regular">`
instead (`keep_regular`, by `unmark_irregular_forms`): every Franki reads past it as it reads past the mark (the app looks
only for class="irregular", src/core/forms.ts), and nothing here marks a line that has it, so the choice stays with the
form in the note itself, through syncs and on every device, with no record kept anywhere else.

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

A noun's forms are compared with its nominative singular the same way (`noun_irregular`, for the languages with case
cards), in classes narrowed by its genitive (`NOUN_CONDITION`), since UniMorph doesn't say a noun's gender and the
genitive does: noc (nocy) is compared with the nouns whose genitive adds -y, not with koc (koca). The genitive itself is
irregular only when it drops the stem (pies: psa), and an accusative that is the nominative or the genitive never is.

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
# Words a class narrowed by a condition form needs (`Analogy.condition`): it already shares an ending and a genitive.
MIN_SUBCLASS = 10
SHARE = 0.2
LONGEST_ENDING = 4

MARK_OPEN = '<span class="irregular">'
MARK_CLOSE = "</span>"
_MARKED = re.compile(r'<span class="irregular">(.*?)</span>', re.S)
# A form the learner keeps unmarked (`keep_regular`).
REGULAR_OPEN = '<span class="regular">'
_REGULAR = re.compile(r'<span class="regular">(.*?)</span>', re.S)
VERBISH = frozenset({"V", "V.PTCP", "V.CVB"})
NOUNISH = frozenset({"N"})
# The line a noun's classes are narrowed by (`Analogy.condition`): its genitive says which kind of noun it is.
NOUN_CONDITION = "genitive · singular"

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


def keep_regular(answer: str) -> str:
    """An answer with its irregular mark taken off and kept unmarked from now on."""
    return REGULAR_OPEN + _MARKED.sub(r"\1", answer) + MARK_CLOSE


def is_kept_regular(line: str) -> bool:
    return bool(_REGULAR.search(line))


def forget_regular(answer: str) -> str:
    """An answer no longer kept unmarked, so marking judges it again."""
    return _REGULAR.sub(r"\1", answer)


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
    stem, ending = (lemma, "") if k == 0 else (lemma[:-k], lemma[-k:])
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
    # A line whose form also splits each ending's class (a noun's genitive singular, `NOUN_CONDITION`): with no gender in
    # UniMorph's file, noc (nocy) and koc (koca) share an ending, but not a genitive, so each is compared with its own kind.
    condition: str | None = None

    @staticmethod
    def build(rows: list[tuple[str, frozenset[str]]], lines: Iterable[tuple[str, str, frozenset[str]]],
              prefer: Callable[[list[str]], str], separable: bool = False, kinds: frozenset[str] = VERBISH,
              condition: str | None = None) -> Analogy:
        """
        `rows` are the Forms field's lines as (key, UniMorph features), each verb's form for one chosen as `form_lines`
        chooses it: all of the row's features and the fewest others, `prefer` among ties. `kinds` are the parts of
        speech read: a verb's (`VERBISH`), or a noun's (`NOUNISH`), whose forms are compared with its nominative
        singular the same way (pies: psa adds nothing to "pi" and is irregular; domek: domku is -ek's -ku).
        """
        matching: dict[frozenset[str], list[tuple[int, int]]] = {}
        best: dict[str, dict[int, tuple[int, list[str]]]] = {}
        for lemma, form, features in lines:
            found = matching.get(features)
            if found is None:
                found = matching[features] = ([(i, len(features - f)) for i, (_, f) in enumerate(rows) if f <= features]
                                              if features & kinds else [])
            for i, extra in found:
                cur = best.setdefault(lemma, {}).get(i)
                if cur is None or extra < cur[0]:
                    best[lemma][i] = (extra, [form])
                elif extra == cur[0]:
                    cur[1].append(form)
        analogy = Analogy(separable, condition=condition)
        lemmas = {_fold(lemma) for lemma in best}
        cond_i = next((i for i, (key, _) in enumerate(rows) if key == condition), None)
        for lemma, chosen in best.items():
            folded = _fold(lemma)
            if _derived(folded, lemmas):
                continue
            given = _token(folded, prefer(chosen[cond_i][1]), separable) if cond_i is not None and cond_i in chosen else ""
            for i, (_, forms) in chosen.items():
                token = _token(folded, prefer(forms), separable)
                for k in range(0, LONGEST_ENDING + 1):
                    if len(folded) > k:
                        script = _script(folded, token, k, separable)
                        if k:
                            analogy.counts.setdefault((rows[i][0], folded[-k:]), Counter())[script] += 1
                        # With no ending taken off (k 0), the words whose condition form only adds to them: noc, nocy.
                        sub = analogy._subclass(folded, given, k) if i != cond_i else None
                        if sub:
                            analogy.counts.setdefault((rows[i][0], sub), Counter())[script] += 1
        return analogy

    def _subclass(self, folded: str, given: str, k: int) -> str | None:
        """An ending's class narrowed by what the condition's form adds ("c|y" for noc: nocy), or None when it keeps no stem."""
        if not given:
            return None
        ending, added = _script(folded, given, k, self.separable)
        return None if ending == "*" else f"{ending}|{added}"

    def irregular(self, key: str, lemma: str, answer: str, given: str = "") -> bool:
        """
        Whether a verb's form for a line can't be made from its infinitive as most verbs of its ending make theirs. `given`
        is the word's own form for the `condition` line, when there is one: compared first with the words whose
        condition form ends the same way, then, where those are too few, with every word of the ending.
        """
        folded = _fold(lemma)
        token = _token(folded, answer, self.separable)
        if not token or token == folded:
            return False
        if self.condition and given and key != self.condition:
            cond = _token(folded, given, self.separable)
            for k in range(LONGEST_ENDING, -1, -1):
                sub = self._subclass(folded, cond, k) if len(folded) > k else None
                seen = self.counts.get((key, sub)) if sub else None
                if seen and sum(seen.values()) >= MIN_SUBCLASS:
                    return seen[_script(folded, token, k, self.separable)] < SHARE * sum(seen.values())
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
    """`lines` with each irregular form's answer marked; a line already marked, kept unmarked, or in a shape of its own, as it is."""
    out = []
    for line in lines:
        parts = _split(line)
        if parts is None or is_marked(line) or is_kept_regular(line) or not irregular(*parts):
            out.append(line)
        else:
            out.append(f"{parts[0]}: {mark(parts[1])}")
    return out


def noun_irregular(analogy: Analogy, lemma: str, lines: list[str]) -> Callable[[str, str], bool]:
    """
    Which of a noun's Forms lines are irregular, by `analogy` built from nouns. An accusative that is the noun's
    nominative or genitive of the same number is regular whatever its ending's class does: which of the two it takes
    goes by whether the noun is alive (kot: kota, dom: dom), which an ending can't say.
    """
    answers = {k: a for k, a in (p for p in map(_split, lines) if p)}

    def first(answer: str) -> str:
        return _fold(re.split(r"\s*(?:/|,)\s*", re.sub(r"<[^>]+>", "", answer).strip())[0])

    def irregular(key: str, answer: str) -> bool:
        case, _, number = key.partition(" · ")
        if case == "accusative" and any(f"{other} · {number}" in answers and first(answers[f"{other} · {number}"]) == first(answer)
                                        for other in ("nominative", "genitive")):
            return False
        if key == "nominative · singular":
            return False
        if key == NOUN_CONDITION:
            # The genitive is what the classes are told apart by, so it can't be judged by them: it's irregular only when
            # it doesn't keep the noun's stem (pies: psa, dzień: dnia), not for taking the ending of a smaller kind (noc: nocy).
            folded, token = _fold(lemma), _token(_fold(lemma), answer, False)
            # The stem with its last letter or two cut; a noun too short to cut is its own stem.
            stems = [folded[: len(folded) - k] for k in (1, 2) if len(folded) > k + 1] or [folded]
            return bool(token) and not any(token.startswith(stem) for stem in stems)
        return analogy.irregular(key, lemma, answer, answers.get(NOUN_CONDITION, ""))
    return irregular


def japanese_irregular(entry: str) -> Callable[[str, str], bool]:
    """Which lines of a Japanese verb's Forms field are irregular (`JAPANESE_IRREGULAR`), by its Entry."""
    word = re.sub(r"\s*\(.*?\)\s*$", "", entry).strip()
    if word not in JAPANESE_IRREGULAR:
        return lambda _key, _answer: False
    keys = JAPANESE_IRREGULAR[word]
    return lambda key, _answer: keys is None or key in keys
