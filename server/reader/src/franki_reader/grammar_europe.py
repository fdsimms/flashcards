"""Grammar points for German, French, Russian, Greek, Polish and Norwegian
(docs/read-and-listen/architecture.md, Grammar). Added on 12 November 2026, with the languages.
The small words French's course teaches are in grammar_french.py.

Each finder takes a line's words, lowercased (grammar.words), and returns the spans that use the
point, as Spanish's do: auxiliaries and particles are matched as words, and verb forms by their
endings with simplemma confirming the word is a form of a verb (its lemma is an infinitive). That's
close but not perfect, on purpose, as for Spanish:

- A form shared by two points counts as neither where the words can't tell them apart (Russian
  говорите is "you speak" and "speak!", so after вы it isn't an imperative).
- Only forms the words show are found: French regular subjunctives look like the present
  (qu'il parle), so only irregular ones (soit, fasse, puisse) count; German separable verbs and
  word order beyond the subordinating words aren't checked.
- A participle after an auxiliary is found within a few words, since the line's punctuation is gone
  by then: German puts it at the end of the clause (hat ihn gestern gesehen).

`FINDERS` is each point's finder by id, for grammar.py to join to the point's name and note in
grammar_points.json; this module doesn't import grammar.py, so the two don't import each other.
"""

import re
import unicodedata
from collections.abc import Callable
from typing import Literal

Span = tuple[int, int]
Finder = Callable[[list[str]], list[Span]]


def _lemma(word: str, code: str) -> str:
    from franki_reader.spaced import lemma  # loads simplemma, only when a draft is checked

    return lemma(word, code)


def _raw_lemma(word: str, code: str) -> str:
    """simplemma's lemma as it gives it, capitals and all."""
    import simplemma

    return str(simplemma.lemmatize(word, lang=code, low_memory=True))


def _known(word: str, code: str) -> bool:
    import simplemma

    return bool(simplemma.is_known(word, lang=code, low_memory=True))


def _each(test: Callable[[list[str], int], bool]) -> Finder:
    return lambda ws: [(i, i + 1) for i in range(len(ws)) if test(ws, i)]


def _either(*finders: Finder) -> Finder:
    return lambda ws: sorted({span for f in finders for span in f(ws)})


def _words(*groups: str) -> frozenset[str]:
    return frozenset(w for g in groups for w in g.split())


def _marker(markers: frozenset[str]) -> Finder:
    return _each(lambda ws, i: ws[i] in markers)


def _aux_then(
    aux: frozenset[str],
    target: Callable[[str], bool],
    window: int,
    skip: frozenset[str] = frozenset(),
    mark: Literal["both", "aux", "target"] = "both",
    stop: frozenset[str] = frozenset(),
    strict: bool = False,
) -> Finder:
    """An auxiliary followed within `window` words by a word `target` accepts. With "both", the
    span runs from the auxiliary to that word when only `skip` words come between, or is that word
    alone. "aux" marks the auxiliary only, and "target" the word only: German puts a participle at
    the end of the clause, often far from its auxiliary. The search ends at a `stop` word (a
    conjunction starts another clause, a determiner means the word after it is a noun), and with
    `strict` at any word that isn't in `skip`."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            if w not in aux:
                continue
            for j in range(i + 1, min(len(ws), i + 1 + window)):
                if ws[j] in stop:
                    break
                if target(ws[j]):
                    if mark == "aux":
                        out.append((i, i + 1))
                    elif mark == "both" and all(b in skip for b in ws[i + 1 : j]):
                        out.append((i, j + 1))
                    else:
                        out.append((j, j + 1))
                    break
                if ws[j] in aux or (strict and ws[j] not in skip):
                    break
        return out

    return find


# ==== German ====


def _de_verb(word: str) -> str | None:
    """The infinitive this word is a form of, or None."""
    lem = _lemma(word, "de")
    return lem if lem != word and lem.endswith("n") else None


def _de_noun(word: str) -> bool:
    """The words are lowercased, so a German noun has lost its capital: this is one simplemma
    knows as a noun when it's capitalized (Garten). Only checked where nothing else says it's a
    verb: after an auxiliary, gefahren is "driven", not Gefahren, "dangers"."""
    return _raw_lemma(word.capitalize(), "de")[0].isupper()


_DE_PREFIXES = ("be", "ver", "er", "ent", "zer", "emp", "miss", "über", "unter", "hinter", "wider")
_DE_GE_PARTICIPLE = re.compile(
    r"^(?:ab|an|auf|aus|bei|ein|mit|nach|vor|zu|zurück|weg|her|hin|los|fest|fort|um|wieder"
    r"|zusammen|vorbei|weiter|heraus|hinaus|herein|hinein|heim|statt|teil|frei|dar)?ge"
)
# Strong participles simplemma can't give a verb for (gefahren is also the noun Gefahren), with
# their infinitives.
_DE_PARTICIPLE_UNLEMMATIZED = {
    "gefahren": "fahren",
    "gefangen": "fangen",
    "gebacken": "backen",
    "gefallen": "fallen",
    "geschehen": "geschehen",
    "erschienen": "erscheinen",
}


def _de_participle(word: str) -> bool:
    """A past participle after an auxiliary. Not geht, gehört or gewinnt: ge- starts the verb there
    (gehen, gehören), so the word is the present tense. A participle that is the same word as a
    prefixed verb's present tense (besucht, studiert, beginnt) can't be told apart, and counts."""
    if not word.endswith(("t", "en")):
        return False
    if word in _DE_PARTICIPLE_UNLEMMATIZED:
        return True
    lem = _de_verb(word)
    if lem is None:
        return False
    if _DE_GE_PARTICIPLE.match(word):
        return word not in (lem[:-2] + "t", lem[:-2] + "et", lem[:-1] + "t")
    return word.endswith("iert") or word.startswith(_DE_PREFIXES)


# Participles spelled as their infinitive: a participle after haben (ich habe es vergessen), and an
# infinitive after werden (ich werde es vergessen).
_DE_PARTICIPLE_AS_INFINITIVE = _words(
    "vergessen bekommen verlassen behalten erhalten enthalten entlassen betreten erfahren"
)


def _de_participle_after_haben(word: str) -> bool:
    return _de_participle(word) or word in _DE_PARTICIPLE_AS_INFINITIVE


def _de_infinitive(word: str) -> bool:
    return word.endswith("en") and len(word) > 3 and _lemma(word, "de") == word


_DE_HABEN = _words("habe hast hat haben habt")
_DE_SEIN = _words("bin bist ist sind seid")
_DE_HATTE = _words("hatte hattest hatten hattet")
_DE_WAR = _words("war warst waren wart")

# Verbs that form the perfect with sein, by infinitive, alone or after a separable prefix
# (ankommen, abfahren). ist verkauft and ist geöffnet are a state, not a perfect.
_DE_SEIN_BASES = _words(
    "sein werden bleiben gehen kommen fahren fliegen laufen rennen reisen wandern schwimmen",
    "springen fallen steigen sinken sterben wachsen folgen landen reiten klettern fließen",
    "rutschen stürzen schmelzen gleiten ziehen eilen marschieren biegen treten kehren",
)
_DE_SEIN_VERBS = _words(
    "geschehen passieren gelingen misslingen aufstehen aufwachen erwachen einschlafen",
    "verschwinden erscheinen entstehen entkommen entfliehen vergehen verreisen begegnen gelangen",
    "geraten scheitern platzen ertrinken starten erschrecken genesen",
)
_DE_SEPARABLE = (
    "ab an auf aus bei ein mit nach vor zu zurück weg her hin los fest fort um wieder zusammen",
    "vorbei weiter heraus hinaus herein hinein heim hoch herunter hinunter hinauf herauf",
)


def _de_sein_participle(word: str) -> bool:
    """A participle of a verb that takes sein (gegangen, angekommen, passiert)."""
    if not _de_participle(word):
        return False
    lem = _de_verb(word) or _DE_PARTICIPLE_UNLEMMATIZED.get(word)
    if lem is None:
        return False
    if lem in _DE_SEIN_VERBS or lem in _DE_SEIN_BASES:
        return True
    return any(
        lem.startswith(prefix) and lem[len(prefix) :] in _DE_SEIN_BASES
        for group in _DE_SEPARABLE
        for prefix in group.split()
    )


_DE_WERDEN = _words("werde wirst wird werden werdet")
_DE_PASSIVE = _DE_WERDEN | _words("wurde wurdest wurden wurdet worden")
_DE_PAST_IRREGULAR = _words(
    "war warst waren wart hatte hattest hatten hattet ging gingen kam kamen sah sahen gab gaben",
    "fand fanden stand standen sprach sprachen nahm nahmen saß saßen lag lagen blieb blieben",
    "schrieb schrieben las lasen trank tranken aß aßen fuhr fuhren lief liefen rief riefen",
    "schlief schliefen fiel fielen hielt hielten ließ ließen wusste wussten dachte dachten",
    "brachte brachten kannte kannten konnte konnten musste mussten wollte wollten durfte",
    "durften sollte sollten mochte mochten wurde wurden trug flog zog bot verlor vergaß",
    "verstand bekam begann gewann traf schwieg stieg wuchs starb half warf",
)


def _de_past(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _DE_PAST_IRREGULAR:
        return True
    lem = _de_verb(w)
    if lem is None or _de_noun(w):
        return False
    stem = lem[:-2] if lem.endswith("en") else lem[:-1]
    return any(w == stem + e for e in ("te", "test", "ten", "tet", "ete", "etest", "eten", "etet"))


_DE_SUBJUNCTIVE = _words(
    "würde würdest würden würdet hätte hättest hätten hättet wäre wärst wären wärt",
    "könnte könntest könnten müsste müssten dürfte dürften möchte möchtest möchten käme gäbe",
    "wüsste",
)
_DE_MODALS = frozenset({"können", "müssen", "dürfen", "sollen", "wollen", "mögen"})
_DE_CONJUNCTIONS = _words("weil dass obwohl ob nachdem bevor")
# Words that start another clause, so a participle or infinitive after one isn't the auxiliary's:
# "Es wird dunkel, und wir gehen" is a present tense.
_DE_NEW_CLAUSE = _DE_CONJUNCTIONS | _words("und aber oder denn sondern wenn als während damit")


# Case, from the words that show it (docs/grammar.md, "Case and aspect"). A noun's own ending
# rarely does, and a lowercased noun can't be told from other words for sure, so a case is found
# from a determiner or pronoun that has only that case (dem, einem, ihm: dative; des: genitive;
# einen, ihn: accusative), with the noun after it marked too where it can be picked out. den,
# meinen, diesen and the rest are the accusative singular or the dative plural, so they count only
# before a singular noun that doesn't end in -en (den Mann, not den Garten, which is also a plural).
_DE_DATIVE = _words(
    "dem einem meinem deinem seinem ihrem unserem unserm eurem keinem diesem jedem welchem jenem",
    "mir dir ihm ihnen zum zur im vom beim am",
)
_DE_ACCUSATIVE = _words("einen ihn mich dich ins ans aufs durchs fürs ums")
# Pronouns stand for a noun, so no word after them is marked with them.
_DE_PRONOUNS = _words("mir dir ihm ihnen ihn mich dich")
_DE_EN = _words("den diesen jeden jenen welchen meinen deinen seinen ihren unseren euren keinen")
_DE_GENITIVE = _words("des")
_DE_ES = _words("eines meines deines seines ihres unseres eures keines dieses jedes jenes")
_DE_DATIVE_ONLY = _words("mit von zu aus bei nach seit gegenüber")


def _de_adjective(word: str) -> bool:
    """An adjective with an ending (großen, alten, kleine): its lemma plus the ending, and not a
    noun's own form (Tages is Tag's, and Tag is a noun)."""
    lem = _lemma(word, "de")
    if lem == word or not any(word == lem + e for e in ("e", "en", "em", "er", "es")):
        return False
    return _raw_lemma(word.capitalize(), "de") != lem.capitalize()


def _de_noun_after(ws: list[str], i: int) -> int | None:
    """The index of the noun a determiner at `i` goes with: the next word, or the one after one
    or two adjectives; None when there's none."""
    j = i + 1
    while j < len(ws) and j <= i + 2 and _de_adjective(ws[j]) and j + 1 < len(ws):
        j += 1
    return j if j < len(ws) and _de_noun(ws[j]) and not _de_adjective(ws[j]) else None


def _de_singular(word: str) -> bool:
    cap = word.capitalize()
    return _raw_lemma(cap, "de") == cap


def _de_case(markers: frozenset[str], *, en: bool = False, es: bool = False) -> Finder:
    """Each of `markers` (with its noun when there is one), and with `en` the den-like words
    before a singular noun not in -en, with `es` the eines-like words before a genitive noun
    (eines Tages, meines Vaters; not dieses Haus, which is nominative or accusative)."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            if w == "am" and i + 1 < len(ws) and ws[i + 1].endswith("sten"):
                continue  # am besten, am liebsten: a superlative, not a place or a day
            noun = None if w in _DE_PRONOUNS else _de_noun_after(ws, i)
            if w in markers:
                out.append((i, noun + 1 if noun is not None else i + 1))
            elif en and w in _DE_EN and noun is not None:
                if i > 0 and ws[i - 1] in _DE_DATIVE_ONLY:
                    continue
                n = ws[noun]
                if _de_singular(n) and not n.endswith("en"):
                    out.append((i, noun + 1))
            elif es and w in _DE_ES and noun is not None:
                n = ws[noun]
                lem = _raw_lemma(n.capitalize(), "de").lower()
                if n in (lem + "s", lem + "es"):
                    out.append((i, noun + 1))
        return out

    return find


_GERMAN: dict[str, Finder] = {
    "de.perfect": _either(
        _aux_then(_DE_HABEN, _de_participle_after_haben, 8, mark="target", stop=_DE_NEW_CLAUSE),
        _aux_then(_DE_SEIN, _de_sein_participle, 8, mark="target", stop=_DE_NEW_CLAUSE),
    ),
    "de.past": _each(_de_past),
    "de.pluperfect": _either(
        _aux_then(_DE_HATTE, _de_participle_after_haben, 8, mark="target", stop=_DE_NEW_CLAUSE),
        _aux_then(_DE_WAR, _de_sein_participle, 8, mark="target", stop=_DE_NEW_CLAUSE),
    ),
    "de.future": _aux_then(_DE_WERDEN, _de_infinitive, 8, mark="aux", stop=_DE_NEW_CLAUSE),
    "de.subjunctive": _marker(_DE_SUBJUNCTIVE),
    "de.passive": _aux_then(_DE_PASSIVE, _de_participle, 8, mark="target", stop=_DE_NEW_CLAUSE),
    "de.modals": _each(lambda ws, i: _lemma(ws[i], "de") in _DE_MODALS),
    # Dass has points of its own (grammar_german.py).
    "de.subordinate": _marker(_DE_CONJUNCTIONS - {"dass"}),
    "de.accusative": _de_case(_DE_ACCUSATIVE, en=True),
    "de.dative": _de_case(_DE_DATIVE),
    "de.genitive": _de_case(_DE_GENITIVE, es=True),
}


# ==== French ====


def _fr_verb(word: str) -> str | None:
    lem = _lemma(word, "fr")
    return lem if lem != word and lem.endswith(("er", "ir", "re", "oir")) else None


_FR_PARTICIPLE_IRREGULAR = _words(
    "été eu fait dit pris mis vu su pu voulu dû venu né mort ouvert écrit lu bu cru reçu connu",
    "vécu appris compris permis promis offert découvert souffert devenu revenu parti sorti",
    "tenu attendu entendu perdu rendu vendu répondu descendu",
)
_FR_PARTICIPLE = re.compile(r"(é|ée|és|ées|i|ie|is|ies|u|ue|us|ues)$")


def _fr_participle(word: str) -> bool:
    """A past participle: listed, alone or agreeing (je les ai vus), or a regular ending on a verb
    simplemma knows (parlé from parler, fini from finir, vendu from vendre). Not vrai or jolie,
    which only end like one."""
    if any(word.removesuffix(a) in _FR_PARTICIPLE_IRREGULAR for a in ("", "e", "s", "es")):
        return True
    match = _FR_PARTICIPLE.search(word)
    if match is None or len(word) < 4:
        return False
    stem = word[: match.start()]
    infinitives = {"é": ("er",), "i": ("ir",), "u": ("re", "oir", "ir")}[match.group()[0]]
    return any(_known(stem + ending, "fr") for ending in infinitives)


_FR_AVOIR = _words("ai as a avons avez ont")
_FR_ETRE = _words("suis es est sommes êtes sont")
# Participles of the verbs that take être (aller, venir, arriver, partir...), as the lemmatizer
# leaves some of them (parti, mort, revenu). est fatigué and est fini are a state, not a perfect.
_FR_ETRE_PARTICIPLES = _words(
    "allé venu arrivé parti sorti entré rentré resté retourné tombé monté descendu né mort",
    "devenu revenu parvenu survenu intervenu décédé passé apparu reparti ressorti retombé",
    "remonté redescendu redevenu arrivé",
)
# se lever, s'est levée: a reflexive verb takes être, so any participle counts after one.
_FR_REFLEXIVE = _words("se s' me m' te t'")
_FR_ADVERBS = _words("pas jamais déjà bien encore toujours plus rien tout beaucoup trop vraiment")
# A noun comes after one of these (J'ai une pensée, I have a thought), so what follows isn't a
# participle.
_FR_DETERMINERS = _words(
    "le la les l' un une des du de d' mon ma mes ton ta tes son sa ses notre nos votre vos leur",
    "leurs ce cet cette ces quelques plusieurs chaque",
)
_FR_IMPERFECT_ENDINGS = ("aient", "ions", "iez", "ais", "ait")
_FR_FUTURE_ENDINGS = ("ons", "ont", "ez", "ai", "as", "a")
_FR_IRREGULAR_STEMS = _words(
    "ser aur ir fer pourr voudr viendr tiendr devr saur verr faudr enverr recevr courr mourr",
    "pleuvr vaudr assiér assoir",
)
# Prefixed verbs keep the irregular stem: devenir → deviendr, concevoir → concevr.
_FR_IRREGULAR_ENDS = ("tiendr", "viendr", "cevr", "courr", "mourr", "verr", "querr", "cueiller")


def _fr_spelling(stem: str) -> str:
    """A stem with its spelling changes undone: achèter-ai is acheter, appeller-ai appeler,
    appuier-ai appuyer."""
    plain = unicodedata.normalize("NFD", stem.replace("y", "i"))
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    return re.sub(r"(.)\1", r"\1", plain)


def _fr_on_stem(word: str, endings: tuple[str, ...]) -> bool:
    """A future or conditional form: the infinitive, or an irregular stem, plus the ending."""
    for ending in endings:
        if word.endswith(ending):
            stem = word[: -len(ending)]
            lem = _fr_verb(word)
            if lem is None or not stem.endswith("r"):
                return False
            return (
                stem in _FR_IRREGULAR_STEMS
                or stem.endswith(_FR_IRREGULAR_ENDS)
                or stem in (lem, lem[:-1])
                or _fr_spelling(stem) in (_fr_spelling(lem), _fr_spelling(lem[:-1]))
            )
    return False


def _fr_future(ws: list[str], i: int) -> bool:
    return _fr_on_stem(ws[i], _FR_FUTURE_ENDINGS)


def _fr_conditional(ws: list[str], i: int) -> bool:
    return _fr_on_stem(ws[i], _FR_IMPERFECT_ENDINGS)


def _fr_imperfect(ws: list[str], i: int) -> bool:
    w = ws[i]
    ending = next((e for e in _FR_IMPERFECT_ENDINGS if w.endswith(e)), None)
    # At least two letters of stem: fait is "does", not an imperfect.
    if ending is None or len(w) - len(ending) < 2 or _fr_conditional(ws, i):
        return False
    lem = _fr_verb(w)
    if lem is None:
        return False
    # Nous étudions and vous étudiez are the present: the imperfect of a verb in -ier has two i's.
    if ending in ("ions", "iez") and (lem.endswith("ier") or lem in ("rire", "sourire")):
        return w[: -len(ending)].endswith("i")
    # connais, plais and apparaît are present tenses of -aître and -aire verbs; their imperfects
    # have the s of connaissais, faisais.
    if lem.endswith(("aître", "aitre", "oître", "aire")) and ending in ("ais", "ait"):
        return w[: -len(ending)].endswith(("iss", "is", "ay"))
    return True


def _fr_etre_participle(word: str) -> bool:
    """A participle of an être verb, with its agreement (allée, venus, nées)."""
    return any(
        word.endswith(agreement) and word[: len(word) - len(agreement)] in _FR_ETRE_PARTICIPLES
        for agreement in ("", "e", "s", "es")
    )


def _fr_etre_perfect(ws: list[str]) -> list[Span]:
    """être and then a participle: only of an être verb (il est parti), or after a reflexive
    pronoun (elle s'est levée, nous nous sommes lavés)."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _FR_ETRE:
            continue
        reflexive = i > 0 and (
            ws[i - 1] in _FR_REFLEXIVE
            or (ws[i - 1] in ("nous", "vous") and i > 1 and ws[i - 2] in ("nous", "vous"))
        )
        for j in range(i + 1, min(len(ws), i + 4)):
            if ws[j] in _FR_DETERMINERS or ws[j] in _FR_AVOIR | _FR_ETRE:
                break
            if _fr_participle(ws[j]) and (reflexive or _fr_etre_participle(ws[j])):
                direct = all(b in _FR_ADVERBS for b in ws[i + 1 : j])
                out.append((i, j + 1) if direct else (j, j + 1))
                break
    return out


def _fr_infinitive(word: str) -> bool:
    return word.endswith(("er", "ir", "re", "oir")) and _lemma(word, "fr") == word


_FR_ALLER = _words("vais vas va allons allez vont")
_FR_OBJECT_PRONOUNS = _words("me te se le la les lui leur nous vous y en m' t' s' l'")
_FR_SUBJUNCTIVE = _words(
    "sois soit soyons soyez soient aie aies ait ayons ayez aient fasse fasses fassions fassiez",
    "fassent puisse puisses puissions puissiez puissent aille ailles aillent sache saches",
    "sachions sachiez sachent veuille veuilles veuillent",
)


def _fr_subjunctive(ws: list[str]) -> list[Span]:
    out = []
    for i, w in enumerate(ws):
        if w in _FR_SUBJUNCTIVE and any(p in ("que", "qu'") for p in ws[max(0, i - 3) : i]):
            out.append((i, i + 1))
    return out


_FRENCH: dict[str, Finder] = {
    "fr.passe_compose": _aux_then(_FR_AVOIR, _fr_participle, 3, _FR_ADVERBS, stop=_FR_DETERMINERS),
    # Its own point, as in the course (grammar_french.py).
    "fr.passe_etre": _fr_etre_perfect,
    "fr.imperfect": _each(_fr_imperfect),
    "fr.future": _each(_fr_future),
    # Only pronouns and adverbs come between: va à la mer, va chez sa mère are a place, not a verb.
    # Not en: it's a pronoun in "va en prendre" but a preposition in "va en voiture", and a noun
    # in -re (voiture, octobre) looks like an infinitive, so the pronoun's use is the one dropped.
    "fr.near_future": _aux_then(
        _FR_ALLER,
        _fr_infinitive,
        3,
        (_FR_OBJECT_PRONOUNS - {"en"}) | _FR_ADVERBS | _words("enfin vite bientôt"),
        strict=True,
    ),
    "fr.conditional": _each(_fr_conditional),
    "fr.subjunctive": _fr_subjunctive,
}


# ==== Russian ====


# Nouns and numerals that end like an infinitive (ночь, пять, радость), which would make
# "будет возможность" a compound future.
_RU_NOT_INFINITIVES = _words(
    "гость мать дочь ночь речь часть власть честь весть страсть память путь пять шесть девять десять"
)


def _ru_noun_like(word: str) -> bool:
    return word in _RU_NOT_INFINITIVES or word.endswith("ость")


def _ru_verb(word: str) -> str | None:
    lem = _lemma(word, "ru")
    endings = ("ть", "ти", "чь", "ться", "тись", "чься")
    if lem == word.replace("ё", "е") or not lem.endswith(endings) or _ru_noun_like(lem):
        return None
    return lem


_RU_PAST = re.compile(r"(л|ла|ло|ли|лся|лась|лось|лись)$")
_RU_PAST_IRREGULAR = _words("мог смог помог пёк нёс вёз лёг умер")


def _ru_past(ws: list[str], i: int) -> bool:
    w = ws[i]
    return w in _RU_PAST_IRREGULAR or (bool(_RU_PAST.search(w)) and _ru_verb(w) is not None)


def _ru_infinitive(word: str) -> bool:
    return (
        word.endswith(("ть", "ти", "чь", "ться", "тись"))
        and not _ru_noun_like(word)
        and _lemma(word, "ru") == word.replace("ё", "е")
    )


_RU_BUDU = _words("буду будешь будет будем будете будут")
_RU_IMPERATIVE_IRREGULAR = _words(
    "будь будьте ешь ешьте пей пейте пиши пишите встань встаньте сядь сядьте ляг лягте",
    "помоги помогите скажи скажите покажи покажите садись садитесь",
)


def _ru_imperative(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _RU_IMPERATIVE_IRREGULAR:
        return True
    lem = _ru_verb(w)
    if lem is None or (i > 0 and ws[i - 1] == "вы"):
        return False  # вы говорите is "you speak"
    base, verb = w, lem.replace("ё", "е")
    for reflexive in ("ся", "сь"):
        if verb.endswith(reflexive):
            verb = verb[:-2]
            base = base.removesuffix(reflexive)
    base = base.removesuffix("те")
    forms = {verb[:-2] + "й", verb[:-3] + "и", verb[:-3] + "ь"}
    if verb.endswith("ти"):
        forms.add(verb[:-2] + "и")  # идти, иди
    return base in forms


_RU_GERUND = re.compile(r"(я|в|вши)$")
_RU_GERUND_REFLEXIVE = re.compile(r"(ясь|вшись)$")


def _ru_gerund(ws: list[str], i: int) -> bool:
    w = ws[i]
    lem = _ru_verb(w)
    if lem is None or _RU_PAST.search(w):
        return False
    # A reflexive verb's verbal adverb ends in -сь (улыбаясь). Its present forms end in -тся
    # (слышится, ведётся, учатся), which the plain -я ending would take for one; simplemma's
    # lemma drops the -ся from some of them, so it's the word that's checked.
    if w.endswith("сь"):
        return bool(_RU_GERUND_REFLEXIVE.search(w))
    # A bare -ся is a gerund only of a verb that isn't reflexive (неся, from нести); возвращайся
    # and ведётся are an imperative and a present tense.
    if w.endswith("ся") and (w.endswith("тся") or lem.endswith(("ся", "сь"))):
        return False
    if not _RU_GERUND.search(w):
        return False
    # Feminine participles end in -ая and -яя too (взятая, читающая). A gerund in -ая is the
    # infinitive's stem and я: читать → читая.
    if w.endswith(("ая", "яя")):
        return lem.endswith(("ать", "ять")) and w == lem[:-2] + "я"
    return True


_RU_COMPARATIVE_IRREGULAR = _words(
    "более менее лучше хуже больше меньше дальше дороже дешевле проще легче выше ниже старше",
    "моложе позже",
)


def _ru_comparative(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _RU_COMPARATIVE_IRREGULAR:
        return True
    lem = _lemma(w, "ru")
    # Not -ий adjectives: for them -ее and -ей are the neuter and the feminine (хорошее, синей).
    return w.endswith(("ее", "ей")) and lem.endswith(("ый", "ой")) and w[:-2] == lem[:-2]


_RU_MOTION = frozenset({"идти", "ехать", "пойти", "поехать"})
_RU_MOTION_OFTEN = frozenset({"ходить", "ездить"})


def _ru_have(ws: list[str], i: int) -> bool:
    """есть after у and the person who has it (У меня есть, У моего брата есть). On its own it is as
    often "to eat" (Я хочу есть)."""
    return ws[i] == "есть" and "у" in ws[max(0, i - 3) : i]


# что after a verb of thinking, knowing or saying joins what is thought or said; anywhere else it
# is as often "what" (Что это?).
_RU_THINKING = _words(
    "думать знать сказать говорить считать понимать понять верить видеть слышать помнить надеяться",
    "бояться забыть решить написать ответить казаться",
)


def _ru_that(ws: list[str], i: int) -> bool:
    return ws[i] == "что" and i > 0 and _lemma(ws[i - 1], "ru") in _RU_THINKING


def _ru_because(ws: list[str]) -> list[Span]:
    return [(i, i + 2) for i in range(len(ws) - 1) if ws[i] == "потому" and ws[i + 1] == "что"]


_RU_KOTORY = _words(
    "который которая которое которые которого которой которому которую которым которых которыми",
    "котором",
)


def _ru_relative(ws: list[str], i: int) -> bool:
    """который after the noun it describes: one that opens the line asks a question (Который час?)."""
    return i > 0 and ws[i] in _RU_KOTORY


# How it feels to someone: the person in the dative, then a word in -о (Мне холодно). There may be a
# word between them (Мне очень холодно, Мне было скучно).
_RU_FEELING = _words(
    "холодно тепло жарко скучно грустно весело плохо хорошо страшно стыдно обидно больно трудно",
    "легко интересно приятно лень жаль",
)
_RU_TO_SOMEONE = _words("мне тебе ему ей нам вам им")


def _ru_feel(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _RU_TO_SOMEONE:
            continue
        j = next((j for j in range(i + 1, min(len(ws), i + 3)) if ws[j] in _RU_FEELING), None)
        if j is not None:
            out.append((i, j + 1))
    return out


# чтобы after a verb of wanting or asking says what someone wants done (хочу, чтобы ты пришёл), not
# what something is for.
_RU_WANTING = frozenset({"хотеть", "просить", "попросить"})


def _ru_purpose(ws: list[str], i: int) -> bool:
    return ws[i] in ("чтобы", "чтоб") and not (i > 0 and _lemma(ws[i - 1], "ru") in _RU_WANTING)


_RUSSIAN: dict[str, Finder] = {
    "ru.past": _each(_ru_past),
    "ru.future": _aux_then(_RU_BUDU, _ru_infinitive, 3),
    "ru.conditional": _marker(_words("бы б")),
    "ru.imperative": _each(_ru_imperative),
    "ru.gerund": _each(_ru_gerund),
    "ru.comparative": _each(_ru_comparative),
    # Added 25 December 2026 with the Russian course; to_be, the present, the plural, numbers and
    # these and those are in grammar_morph.py.
    "ru.formal": _marker(_words("ты тебя тебе тобой вы вас вам вами")),
    "ru.possessive": _marker(
        _words(
            "мой моя моё мое моего моей моему моим мою моих моими моём моем мои",
            "твой твоя твоё твое твоего твоей твоему твоим твою твоих твоими твоём твоем твои",
            "свой своя своё свое своего своей своему своим свою своих своими своём своем свои",
            "наш наша наше нашего нашей нашему нашим нашу наших нашими нашем наши",
            "ваш ваша ваше вашего вашей вашему вашим вашу ваших вашими вашем ваши",
            # Чей asks whose, as the point's card does (Чья это книга?).
            "чей чья чьё чье чьего чьей чьему чьим чью чьих чьими чьём чьем чьи",
        )
    ),
    "ru.have": _each(_ru_have),
    "ru.ne": _marker(_words("не")),
    "ru.motion": _each(lambda ws, i: _lemma(ws[i], "ru") in _RU_MOTION),
    "ru.motion_often": _each(lambda ws, i: _lemma(ws[i], "ru") in _RU_MOTION_OFTEN),
    "ru.that": _each(_ru_that),
    "ru.feel": _ru_feel,
    "ru.impersonal": _marker(_words("надо нужно можно нельзя")),
    "ru.superlative": _marker(
        _words("самый самая самое самые самого самой самому самую самым самых самыми самом")
    ),
    "ru.hurts": _marker(_words("болит болят болел болела болело болели")),
    "ru.relative": _each(_ru_relative),
    "ru.because": _ru_because,
    "ru.if": _marker(_words("если")),
    "ru.purpose": _each(_ru_purpose),
}


# ==== Greek ====


def _el_verb(word: str) -> str | None:
    lem = _lemma(word, "el")
    # Simplemma's εγώ, for εμείς and μένα, only ends like one.
    return lem if lem not in (word, "εγώ") and lem.endswith(("ω", "ώ", "μαι")) else None


# Small words that end as a verb's "I" does.
_EL_NOT_I = _words("πάνω επάνω κάτω έξω πίσω γύρω μέσω λόγω εδώ εγώ ευρώ οκτώ οχτώ και")


def _el_verb_word(word: str) -> bool:
    """Any form of a verb, "I" of the present included, which is the verb itself (βλέπω)."""
    if _el_verb(word) is not None:
        return True
    own = word.endswith(("ω", "ώ", "μαι")) and _lemma(word, "el") == word
    return (own and word not in _EL_NOT_I and _known(word, "el")) or word == "πρέπει"


_EL_PAST = re.compile(r"(α|ες|ε|αμε|ατε|αν|ανε|ηκα|ηκες|ηκε|ήκαμε|ήκατε|ηκαν)$")
_EL_PAST_IRREGULAR = _words("ήμουν ήσουν ήταν ήμασταν ήσασταν")
_EL_NOT_VERBS = _words("θα να όταν μα αλλά ότι")
# Present middle-voice endings that end like a past form: καθόμαστε, έρχεστε.
_EL_PRESENT_MIDDLE = ("μαστε", "εστε", "σαστε")
# Commands that end like a past form's -ε or -ες: πες, δες, έλα, κάνε.
_EL_IMPERATIVES = _words("πες δες έλα κάνε φάε πάρε βάλε δώσε φέρε δείξε κοίτα σταμάτα πρόσεχε")


def _el_past(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _EL_PAST_IRREGULAR:
        return True
    if w in _EL_NOT_VERBS or w in _EL_IMPERATIVES or w.endswith(_EL_PRESENT_MIDDLE):
        return False
    # Each person's present ends differently from its past: you-plural -τε (θέλετε) against -ατε,
    # we -ουμε and -άμε (γράφουμε, μιλάμε) against -αμε, and they, colloquially, -ουνε (γράφουνε)
    # against -ανε. A command ends in -τε too (πατήστε).
    for present, past in (("τε", "ατε"), ("με", "αμε"), ("νε", "ανε")):
        if w.endswith(present) and not w.endswith(past):
            return False
    return bool(_EL_PAST.search(w)) and _el_verb(w) is not None


_EL_IMPERFECT_ENDINGS = ("αμε", "ατε", "ανε", "αν", "ες", "α", "ε")
# A verb stressed on the end (μιλάω, μπορώ) has an imperfect in -ούσα, and a middle one in -όταν, -ονταν.
_EL_IMPERFECT_OWN = re.compile(r"(ούσα|ούσες|ούσε|ούσαμε|ούσατε|ούσαν|ούσανε|όταν|όντουσαν|ονταν)$")


def _unaccented(word: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", word) if not unicodedata.combining(c))


def _el_imperfect(ws: list[str], i: int) -> bool:
    """A past form made on the present stem (έγραφα from γράφω), where the simple past changes it (έγραψα)."""
    w = ws[i]
    lem = _el_verb(w)
    if lem is None:
        return False
    if _EL_IMPERFECT_OWN.search(w):
        return True
    stem = _unaccented(lem).removesuffix("ω")
    plain = _unaccented(w)
    for ending in _EL_IMPERFECT_ENDINGS:
        if plain.endswith(ending) and plain.removesuffix(ending) in (stem, "ε" + stem):
            return True
    return False


def _el_perfect_form(word: str) -> bool:
    """The form after έχω or είχα: γράψει, πάει, φάει."""
    return word.endswith(("ει", "εί")) and _el_verb(word) is not None


_EL_PRONOUNS = _words("το τα τον την τους μου σου του της μας σας")
_EL_BETWEEN = _EL_PRONOUNS | _words("ήδη μόλις ακόμα πια")
_EL_NEW_CLAUSE = _words("και αλλά ή ότι που αν όταν επειδή")


# Case, from the article or pronoun, which shows it where the noun's ending often doesn't
# (docs/grammar.md, "Case and aspect"). του, της and των are genitive whether they're the article
# or a pronoun (του είπα, "I told him", is a genitive too); τον, την, τις and σε's contractions
# (στο, στην) are accusative. τους is the accusative article and pronoun but also the genitive
# pronoun (το σπίτι τους), so it counts only before a word ending like an accusative plural. το and
# τα are nominative or accusative and aren't counted. The noun after it is marked too when it ends
# as that case does.
_EL_GENITIVE = _words("του της των ενός μιας στου")
_EL_ACCUSATIVE = _words("τον την τη τις έναν στον στην στη στο στους στις στα")
_EL_FUNCTION = (
    _EL_PRONOUNS
    | _EL_GENITIVE
    | _EL_ACCUSATIVE
    | _words(
        "ο η οι το τα ένας μια μία ένα σε στα",
        "θα να δεν μην και αλλά ή ότι που αν όταν επειδή πολύ πάντα ποτέ εδώ εκεί τώρα μετά πριν",
        "κάθε με για από ως χωρίς εγώ εσύ εμείς εσείς",
        "ήδη μόλις ακόμα πια είναι",
    )
)
_EL_GENITIVE_ENDINGS = ("ου", "ού", "ων", "ών", "ας", "άς", "ης", "ής", "ους", "ούς", "εως")
_EL_ACCUSATIVE_PLURAL = ("ους", "ούς", "ες", "ές", "εις", "είς")


def _el_nominal(word: str, endings: tuple[str, ...] | None) -> bool:
    """A word that can be the noun or adjective after an article: not a verb or a function word,
    and, when `endings` are given, ending in one of them."""
    if word in _EL_FUNCTION or not word.isalpha() or _el_verb_word(word):
        return False
    return endings is None or word.endswith(endings)


def _el_case(
    markers: frozenset[str], endings: tuple[str, ...] | None, tous: bool = False
) -> Finder:
    """Each of `markers`, and with `tous` τους before an accusative plural, with up to two words
    after it that `_el_nominal` accepts."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            if w in markers:
                pass
            elif w == "τους" and tous:
                if not (i + 1 < len(ws) and _el_nominal(ws[i + 1], _EL_ACCUSATIVE_PLURAL)):
                    continue
            else:
                continue
            end = i + 1
            while end < len(ws) and end <= i + 2 and _el_nominal(ws[end], endings):
                end += 1
            out.append((i, end))
        return out

    return find


_GREEK: dict[str, Finder] = {
    "el.tha": _marker(_words("θα")),
    "el.na": _marker(_words("να")),
    "el.past": _each(lambda ws, i: _el_past(ws, i) and not _el_imperfect(ws, i)),
    "el.imperfect": _each(lambda ws, i: _el_past(ws, i) and _el_imperfect(ws, i)),
    # Only pronouns come between: έχει σπίτι και μένει is "has a house and lives", not a perfect.
    "el.perfect": _aux_then(
        _words("έχω έχεις έχει έχουμε έχετε έχουν έχουνε"),
        _el_perfect_form,
        3,
        _EL_BETWEEN,
        stop=_EL_NEW_CLAUSE,
        strict=True,
    ),
    "el.pluperfect": _aux_then(
        _words("είχα είχες είχε είχαμε είχατε είχαν είχανε"),
        _el_perfect_form,
        3,
        _EL_BETWEEN,
        stop=_EL_NEW_CLAUSE,
        strict=True,
    ),
    "el.genitive": _el_case(_EL_GENITIVE, _EL_GENITIVE_ENDINGS),
    "el.accusative": _el_case(_EL_ACCUSATIVE, None, tous=True),
}


# ==== Polish ====


# Infinitives end in -ć, or in -c for a few verbs; any other word in -c is a noun (noc, owoc, koc).
_PL_C_INFINITIVES = ("móc", "piec", "biec", "ciec", "lec", "rzec", "strzec", "tłuc", "wlec")


def _pl_infinitive_shape(word: str) -> bool:
    return word.endswith(("ć",) + _PL_C_INFINITIVES)


def _pl_verb(word: str) -> str | None:
    lem = _lemma(word, "pl")
    return lem if lem != word and _pl_infinitive_shape(lem) else None


_PL_PAST = re.compile(r"(łem|łam|łeś|łaś|ł|ła|ło|liśmy|łyśmy|liście|łyście|li|ły)$")


def _pl_past(ws: list[str], i: int) -> bool:
    return bool(_PL_PAST.search(ws[i])) and _pl_verb(ws[i]) is not None


_PL_CONDITIONAL = re.compile(r"(ł[aoy]?|li)(bym|byś|by|byśmy|byście)$")
_PL_MODALS = frozenset({"chcieć", "musieć", "móc", "umieć", "lubić", "woleć", "potrafić"})


def _pl_conditional(ws: list[str], i: int) -> bool:
    return ws[i] in ("by", "gdyby") or bool(_PL_CONDITIONAL.search(ws[i]))


def _pl_infinitive(word: str) -> bool:
    return _pl_infinitive_shape(word) and _lemma(word, "pl") == word


def _pl_modals(ws: list[str]) -> list[Span]:
    """Any form of a modal verb, followed within two words by an infinitive."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if _lemma(w, "pl") not in _PL_MODALS:
            continue
        for j in range(i + 1, min(len(ws), i + 3)):
            if _pl_infinitive(ws[j]):
                out.append((i, j + 1))
                break
    return out


_PL_MOTION = frozenset(
    {"iść", "pójść", "chodzić", "jechać", "pojechać", "jeździć", "lecieć", "polecieć", "latać"}
)


def _pl_motion(ws: list[str], i: int) -> bool:
    return _lemma(ws[i], "pl") in _PL_MOTION


_PL_KTORY = _words("który która które którego której któremu którym którą których którymi którzy")


def _pl_relative(ws: list[str], i: int) -> bool:
    """który after the noun it describes: one that opens the line asks a question (Który?)."""
    return i > 0 and ws[i] in _PL_KTORY


# żeby after a verb of wanting or asking says what someone wants done (chcę, żeby przyszedł),
# not what something is for.
_PL_WANTING = frozenset({"chcieć", "prosić", "woleć", "kazać"})


def _pl_purpose(ws: list[str], i: int) -> bool:
    return ws[i] in ("żeby", "aby") and not (i > 0 and _lemma(ws[i - 1], "pl") in _PL_WANTING)


_POLISH: dict[str, Finder] = {
    "pl.past": _each(_pl_past),
    "pl.future": _marker(_words("będę będziesz będzie będziemy będziecie będą")),
    "pl.conditional": _each(_pl_conditional),
    "pl.czy": _marker(_words("czy")),
    "pl.modals": _pl_modals,
    # Added 5 December 2026 with the goal-led Polish course.
    "pl.formal": _marker(_words("pan pani pana panu panem panią państwo państwa państwu państwem")),
    "pl.possessive": _marker(
        _words(
            "mój moja moje mojego mojej mojemu moim moją moich moimi moi",
            "twój twoja twoje twojego twojej twojemu twoim twoją twoich twoimi twoi",
            "swój swoja swoje swojego swojej swojemu swoim swoją swoich swoimi swoi",
            "nasz nasza nasze naszego naszej naszemu naszym naszą naszych naszymi nasi",
            "wasz wasza wasze waszego waszej waszemu waszym waszą waszych waszymi wasi",
            # Czyj asks whose, as the point's card does (Czyj to płaszcz?).
            "czyj czyja czyje czyjego czyjej czyjemu czyim czyją czyich czyimi czyi",
        )
    ),
    "pl.motion": _each(_pl_motion),
    "pl.that": _marker(_words("że")),
    # Not to, which is as often "it" or "this is" (To jest dom) as "this", nor ci, as often
    # "to you" (Życzę ci) as "these".
    "pl.demonstratives": _marker(
        _words(
            "ten ta tę tego tej temu tym tą te tych tymi",
            "tamten tamta tamto tamtą tamtego tamtej tamtemu tamtym tamte tamtych tamtymi tamci",
        )
    ),
    "pl.impersonal": _marker(_words("trzeba można warto")),
    "pl.relative": _each(_pl_relative),
    "pl.because": _marker(_words("bo ponieważ")),
    "pl.if": _marker(_words("jeśli jeżeli")),
    "pl.purpose": _each(_pl_purpose),
}


# ==== Norwegian ====


def _nb_verb(word: str) -> str | None:
    lem = _lemma(word, "nb")
    return lem if lem != word else None


_NB_PAST_IRREGULAR = _words(
    "var hadde gikk kom fikk sa tok ble gjorde visste ville kunne skulle måtte sto satt lå drakk",
    "skrev fant ga gav sov løp fløy dro holdt lo slo sang traff vant solgte fortalte spurte la",
)
_NB_SUBJECTS = _words("jeg du han hun vi dere de den det man")
# Neuter nouns that end in -e, whose "the" is built as a verb's past is (hodet, bildet).
_NB_NEUTER_E = _words("bilde eple øye øre hode møte belte stykke hjerte teppe skjørte rike")


def _nb_past(ws: list[str], i: int) -> bool:
    w, after = ws[i], ws[i + 1] if i + 1 < len(ws) else ""
    if w == "kom" and i == 0 and after not in _NB_SUBJECTS:
        return False  # kom hit!
    if w in _NB_PAST_IRREGULAR:
        return True
    lem = _nb_verb(w)
    # A verb's infinitive ends in a vowel; huset and barnet are nouns with their article.
    if lem is None or lem[-1] not in "aeiouyæøå" or lem in _NB_NEUTER_E:
        return False
    stem = lem.removesuffix("e")
    if w in (stem + "te", stem + "de", lem + "dde"):
        return True
    # -et is also a neuter noun's ending (ekteskapet), so only beside a subject: jeg snakket, i går
    # snakket vi.
    beside = {ws[i - 1] if i else "", after}
    return w == stem + "et" and bool(beside & _NB_SUBJECTS)


_NB_PARTICIPLE_IRREGULAR = _words(
    "vært hatt gått kommet sett fått sagt tatt blitt gjort visst villet kunnet skullet måttet",
    "stått sittet ligget drukket spist skrevet funnet gitt sovet løpt flydd fløyet dratt holdt ledd",
    "sunget truffet vunnet solgt fortalt spurt lagt bodd lest",
)


def _nb_participle(word: str) -> bool:
    """A past participle: listed, or built on its verb's infinitive (snakket from snakke, kjøpt from
    kjøpe, bodd from bo). Not huset, a noun with its article."""
    if word in _NB_PARTICIPLE_IRREGULAR:
        return True
    lem = _nb_verb(word)
    if lem is None or lem[-1] not in "aeiouyæøå" or lem in _NB_NEUTER_E:
        return False
    stem = lem.removesuffix("e")
    # gått, stått and sett are the verb's own +tt; nytt and fritt are adjectives.
    return word in (stem + "et", stem + "t", stem + "d", lem + "dd") or (
        lem in _NB_TT and word == lem + "tt"
    )


_NB_ADVERBS = _words("ikke aldri allerede alltid også bare nettopp nesten")
_NB_TT = _words("gå stå slå få se le flå")


def _nb_future(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w == "kommer":
            # Kommer til å, with who it is or ikke between: jeg kommer ikke til å jobbe.
            for j in range(i + 1, min(i + 4, len(ws) - 1)):
                if ws[j : j + 2] == ["til", "å"]:
                    out.append((i, j + 2))
        elif w == "skal" and any(_lemma(x, "nb") == x for x in ws[i + 1 : i + 3]):
            out.append((i, i + 1))
    return out


def _nb_s_passive(ws: list[str], i: int) -> bool:
    w = ws[i]
    lem = _lemma(w, "nb")
    return len(w) > 4 and lem.endswith("e") and w == lem + "s"


def _nb_passive(ws: list[str]) -> list[Span]:
    found = _aux_then(_words("blir ble bli blitt"), _nb_participle, 3, _NB_ADVERBS)(ws)
    return sorted(set(found) | set(_each(_nb_s_passive)(ws)))


_NORWEGIAN: dict[str, Finder] = {
    "nb.past": _each(_nb_past),
    "nb.perfect": _aux_then(_words("har"), _nb_participle, 3, _NB_ADVERBS),
    "nb.pluperfect": _aux_then(_words("hadde"), _nb_participle, 3, _NB_ADVERBS),
    "nb.future": _nb_future,
    "nb.passive": _nb_passive,
}


FINDERS: dict[str, Finder] = {**_GERMAN, **_FRENCH, **_RUSSIAN, **_GREEK, **_POLISH, **_NORWEGIAN}
