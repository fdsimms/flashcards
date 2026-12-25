"""Grammar points for German beside its tenses and cases, which are in grammar_europe.py
(docs/read-and-listen/architecture.md, Grammar).

Each finder takes a line's words, lowercased (grammar.words), and returns the spans that use the
point: most by their own small words (gern, dass, zum), and where a word has two jobs (der is "the"
and "who", es is "it" in several ways) by the words around it. Two things are lost before a line
gets here. Capitals: Sie is found where German mostly means "you" by it, right after its verb
(sprechen Sie), since sie sprechen is as often "they". Commas: a clause ends at a word that starts
another, or at the end of the line. Close but not perfect, as every language's are.

`FINDERS` is each point's finder by id, for grammar.py to join to the point in grammar_points.json;
this module doesn't import grammar.py, so the two don't import each other.
"""

from collections.abc import Callable

from franki_reader.grammar_europe import (
    _DE_HABEN,
    _DE_HATTE,
    _DE_MODALS,
    _DE_NEW_CLAUSE,
    _DE_SEIN,
    _DE_WAR,
    _DE_WERDEN,
    Finder,
    Span,
    _de_adjective,
    _de_infinitive,
    _de_noun,
    _de_noun_after,
    _de_participle,
    _de_participle_after_haben,
    _de_past,
    _de_sein_participle,
    _de_verb,
    _each,
    _known,
    _lemma,
    _marker,
    _raw_lemma,
    _words,
)
from franki_reader.split_verbs import PARTICLES

_SUBJECTS = _words("ich du er sie es wir ihr man")
_WOULD = _words("würde würdest würden würdet hätte hättest hätten hättet möchte möchtest möchten")
_MAY = _words("kann kannst könnt muss musst müsst darf darfst dürft soll sollst sollt will willst")
_MODAL_FORMS = _MAY | _words("wollt können müssen dürfen sollen wollen möchte möchtest möchten")
# Eine and meine are also the verbs einen and meinen to simplemma, and look like describing words.
_DETERMINERS = frozenset(
    stem + end
    for stem in ("ein", "kein", "mein", "dein", "sein", "ihr", "unser", "dies", "jed", "welch")
    for end in ("", "e", "en", "em", "er", "es")
)


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


def _noun(word: str) -> bool:
    return word != "" and _de_noun(word)


def _clause(ws: list[str], i: int) -> range:
    """The indexes of the clause word `i` is in, as far as the words that start one show it."""
    a, b = i, i + 1
    while a > 0 and ws[a] not in _DE_NEW_CLAUSE:
        a -= 1
    while b < len(ws) and ws[b] not in _DE_NEW_CLAUSE:
        b += 1
    return range(a, b)


def _before(ws: list[str], i: int) -> list[str]:
    return [ws[j] for j in _clause(ws, i) if j < i]


def _after(ws: list[str], i: int) -> list[str]:
    return [ws[j] for j in _clause(ws, i) if j > i]


def _pair(first: frozenset[str], second: frozenset[str]) -> Finder:
    """A word of each side by side, in either order: es gibt, gibt es."""
    return lambda ws: [
        (i, i + 2)
        for i in range(len(ws) - 1)
        if (ws[i] in first and ws[i + 1] in second) or (ws[i] in second and ws[i + 1] in first)
    ]


def _sein(ws: list[str], i: int) -> bool:
    """To be, not the helper of a perfect (ich bin gegangen)."""
    return ws[i] in _DE_SEIN and not any(_de_sein_participle(w) for w in _after(ws, i))


def _haben(ws: list[str], i: int) -> bool:
    """Having something, not the helper of a perfect (ich habe gegessen)."""
    return ws[i] in _DE_HABEN and not any(_de_participle_after_haben(w) for w in _after(ws, i))


def _present(ws: list[str], i: int) -> bool:
    """A verb in the present: not sein, haben, a modal or werden, which have points of their own."""
    w = ws[i]
    beside = {_word(ws, i - 1), _word(ws, i + 1)}
    if w in _DETERMINERS or _lemma(w, "de") in _DE_MODALS | {"sein", "haben", "werden", "bitten"}:
        return False
    if _de_infinitive(w):
        # Wir lernen, sprechen Sie: the same word as the infinitive, so it needs its subject beside
        # it and no helper before it (können wir gehen).
        return bool(beside & {"wir", "sie"}) and not any(
            b in _MODAL_FORMS | _WOULD | _DE_WERDEN or b == "zu" for b in _before(ws, i)
        )
    lem = _de_verb(w)
    if lem is None or not w.endswith(("e", "st", "t")):
        return False
    if _de_past(ws, i) or _command(ws, i):
        return False
    if _de_noun(w) and not beside & _SUBJECTS:
        return False  # die Liebe, das Spiel: lowercased, a noun looks like the verb
    helpers = _DE_HABEN | _DE_SEIN | _DE_HATTE | _DE_WAR | _DE_WERDEN
    return not (_de_participle(w) and any(b in helpers for b in _before(ws, i)))


def _sie_polite(ws: list[str], i: int) -> bool:
    """Sie right after its verb (sprechen Sie): "they" mostly comes before it."""
    said = _word(ws, i - 1)
    return ws[i] == "sie" and (
        said in ("sind", "haben")
        or said in _MODAL_FORMS - _MAY | {"werden"}
        or _de_infinitive(said)
    )


def _article(ws: list[str], i: int) -> bool:
    """The or a before its noun. Dem, den and einen show a case, which is another point."""
    dative = ws[i] == "der" and _word(ws, i - 1) in _PLACE_WORDS | _DATIVE_PREPOSITIONS
    that = _word(ws, i + 1) in _DETERMINERS  # ist das eine Katze: "that", with an article after it
    return (
        ws[i] in _words("der die das ein eine")
        and not dative
        and not that
        and _de_noun_after(ws, i) is not None
    )


_DATIVE_PREPOSITIONS = _words("mit von zu aus bei nach seit gegenüber")
_PLACE_WORDS = _words("in auf unter neben hinter über zwischen")
_OWNERS = ("mein", "dein", "sein", "ihr", "unser", "unsr", "euer", "eur")
_ENDINGS = ("", "e", "en", "em", "er", "es")


def _possessive(ws: list[str], i: int) -> bool:
    owner = next((o for o in _OWNERS if ws[i] in {o + e for e in _ENDINGS}), None)
    # Sein is also "to be" and ihr also "her" and "you", so those need their noun.
    return owner is not None and (owner not in ("sein", "ihr") or _de_noun_after(ws, i) is not None)


_NUMBERS = _words("zwei drei vier fünf sechs sieben acht neun zehn elf zwölf zwanzig hundert")
_MEASURES = _words("euro kilo uhr grad prozent liter pfund mal")  # zwei Kilo, fünf Euro: as for one
_SEVERAL = _words("viele wenige einige alle mehrere keine meine deine seine ihre unsere diese die")


def _plural(ws: list[str]) -> list[Span]:
    """More than one of a noun, after a number or a word that can go before several."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        noun = _de_noun_after(ws, i) if w in _NUMBERS | _SEVERAL else None
        if noun is None or ws[noun] in _MEASURES:
            continue
        # Zwei Brötchen is the same word as one, so only the number shows it.
        if w in _NUMBERS or _raw_lemma(ws[noun].capitalize(), "de").lower() != ws[noun]:
            out.append((i, noun + 1))
    return out


def _es_gibt(ws: list[str]) -> list[Span]:
    # "Er gibt es mir" is giving it.
    pairs = _pair(_words("es"), _words("gibt gab"))(ws)
    return [(a, b) for a, b in pairs if ws[a] == "es" or _word(ws, a - 1) not in _SUBJECTS]


_TIMES = _words(
    "januar februar märz april mai juni juli august september oktober november dezember frühling",
    "sommer herbst winter frühjahr moment jahr monat woche urlaub",
)
_DATIVE_ARTICLES = _words(
    "dem der einem einer meinem meiner deinem deiner seinem seiner ihrem ihrer unserem unserer",
)


def _place(ws: list[str]) -> list[Span]:
    """Where something is: im, in der, auf dem. Im Sommer is when, not where."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        end = i + 1 if w == "im" else i + 2
        if w != "im" and not (w in _PLACE_WORDS and _word(ws, i + 1) in _DATIVE_ARTICLES):
            continue
        if _de_noun_after(ws, end - 1) is not None and _word(ws, end) not in _TIMES:
            out.append((i, end))
    return out


_QUALITIES = _words(
    "neu alt groß klein gut schlecht schön hässlich teuer billig rot blau grün gelb schwarz weiß",
    "braun grau jung lang kurz hoch niedrig warm kalt heiß schnell langsam interessant langweilig",
    "schwierig einfach leicht schwer lecker scharf süß sauer frisch sauber schmutzig stark schwach",
    "berühmt hübsch nett freundlich lustig laut leise dick dünn schlank voll leer offen",
)
_IS = _DE_SEIN | _DE_WAR
_VERY = _words("sehr so zu nicht ganz ziemlich wirklich auch immer noch")


def _adjective(ws: list[str], i: int) -> bool:
    """A describing word with its ending before a noun, or a common one after ist."""
    w = ws[i]
    ending = _de_adjective(w) or (_lemma(w, "de") in _QUALITIES and w not in _QUALITIES)
    if ending and w not in _DETERMINERS | _SEVERAL and _noun(_word(ws, i + 1)):
        # Ein neuer Tag has an ending, where neuer als has more; lieber Tee is "rather tea".
        return w not in _MORE and not _of_all(ws, i)
    said = i - 1
    while _word(ws, said) in _VERY | {"es", "das", "er", "sie"}:
        said -= 1
    weather = "es" in ws[max(0, i - 3) : i] and w in _WEATHER
    return w in _QUALITIES and _word(ws, said) in _IS and not weather and not _to_me(ws, i)


_WEATHER = _words("kalt warm heiß kühl sonnig windig neblig bewölkt nass schwül trocken")
_ME = _words("mir dir ihm ihr uns euch ihnen")


def _to_me(ws: list[str], i: int) -> bool:
    return any(w in _ME for w in ws[max(0, i - 4) : i])


_SET_ZUM = _words("glück beispiel geburtstag mitnehmen teil schluss ersten zweiten letzten erst")


def _zum(ws: list[str], i: int) -> bool:
    after = _word(ws, i + 1)
    # Zum Lesen is "for reading", a verb made a noun.
    return ws[i] in ("zum", "zur") and after not in _SET_ZUM and not _de_infinitive(after)


def _gerade(ws: list[str], i: int) -> bool:
    """Right now: with the perfect (gerade gegessen) it is "just"."""
    return ws[i] == "gerade" and not (
        any(_de_participle(w) for w in _after(ws, i))
        and any(w in _DE_HABEN | _DE_SEIN | _DE_HATTE | _DE_WAR for w in _before(ws, i))
    )


def _gern(ws: list[str], i: int) -> bool:
    """Liking to do it: not "I would like" (hätte gern, würde gern, möchte gern)."""
    return ws[i] in ("gern", "gerne") and not any(w in _WOULD for w in _before(ws, i))


_WISH = _words("hoffe hoffst hofft hoffen möchte möchtest möchten will wünsche danke dankbar schön")


def _dass(wish: bool) -> Callable[[list[str], int], bool]:
    """Dass after a wish or thanks (ich hoffe, dass du kommst), or after anything else."""

    def test(ws: list[str], i: int) -> bool:
        return ws[i] == "dass" and (_word(ws, i - 1) in _WISH) == wish

    return test


_THESE = _words("dieser diese dieses diesen diesem")


def _it(ws: list[str], i: int) -> bool:
    """Ihn, and sie or es when a subject comes just before it: ich nehme sie, kaufst du es."""
    w = ws[i]
    if w == "ihn":
        return True
    if w not in ("sie", "es") or _word(ws, i + 1) in _words(
        "ist sind war gibt regnet schneit geht"
    ):
        return False
    near, far = _word(ws, i - 1), _word(ws, i - 2)
    if near in _SUBJECTS - {"es"}:
        return True
    return far in _SUBJECTS - {"es"} and (_de_verb(near) is not None or near in _MODAL_FORMS)


def _es_ist(ws: list[str]) -> list[Span]:
    """The weather: es ist kalt, heute ist es sonnig, es regnet."""
    out: list[Span] = []
    for a, b in _pair(_words("es"), _words("ist war wird"))(ws):
        said = b
        while _word(ws, said) in _VERY | _words("heute gestern draußen hier"):
            said += 1
        if _word(ws, said) in _WEATHER and not any(w in _ME for w in ws[max(0, a - 1) : said]):
            out.append((a, b))
    return sorted(out + _pair(_words("es"), _words("regnet schneit regnete schneite"))(ws))


_FELT = _words("kalt warm heiß schlecht übel schwindlig schwindelig langweilig")


def _mir_ist(ws: list[str]) -> list[Span]:
    return [
        (a, b)
        for a, b in _pair(_ME, _words("ist war wird"))(ws)
        if any(w in _FELT for w in ws[b : b + 3])
    ]


def _split_off(ws: list[str], i: int) -> bool:
    """The first part of a verb at the end of its clause, with the rest of the verb before it."""
    if ws[i] not in PARTICLES or i == 0:
        return False
    if i + 1 < len(ws) and ws[i + 1] not in _DE_NEW_CLAUSE | _words("ich du er wir"):
        return False
    for w in reversed(_before(ws, i)[-8:]):
        verb = None if w in _DETERMINERS else _de_verb(w)
        if verb in _DE_MODALS or verb in ("sein", "haben"):
            return False  # ich muss weg, er ist weg
        if verb and _known(ws[i] + verb, "de"):
            return True
    return False


_BACK_TO = {"mich": "ich", "mir": "ich", "dich": "du", "dir": "du", "uns": "wir", "euch": "ihr"}


def _reflexive(ws: list[str], i: int) -> bool:
    """Sich, or a pronoun for the one doing it: ich wasche mich, wenn du dich beeilst."""
    who = _BACK_TO.get(ws[i])
    return ws[i] == "sich" or (who is not None and who in ws[max(0, i - 3) : i])


_TELL_IRREGULAR = _words("nimm gib iss lies hilf sprich vergiss sieh wirf triff sei hab tu")


def _command(ws: list[str], i: int) -> bool:
    """A verb's stem that opens the line, or follows bitte: komm, warte bitte, bitte hör zu."""
    w = ws[i]
    if i > 0 and not (_word(ws, i - 1) == "bitte" or (i == 1 and ws[0] in _words("dann und also"))):
        return False
    if _word(ws, i + 1) in _SUBJECTS - {"es", "sie"}:
        return False  # warte ich, lerne ich
    if w in _TELL_IRREGULAR:
        return True
    if _de_infinitive(w):
        return _word(ws, i + 1) == "sie" and "bitte" in ws
    lem = _de_verb(w)
    if lem is None or lem in ("bitten", "danken") or lem in _DE_MODALS or w.endswith(("st", "en")):
        return False
    stem = lem.removesuffix("en") if lem.endswith("en") else lem.removesuffix("n")
    return w in (stem, stem + "e") and not (_de_noun(w) and _word(ws, i + 1) in _IS)


def _was_fuer(ws: list[str], i: int) -> bool:
    """Für or ohne, not was für ein ("what kind of") or ohne zu ("without doing")."""
    if ws[i] == "ohne":
        return "zu" not in ws[i + 1 : i + 6] and _word(ws, i + 1) != "dass"
    return ws[i] == "für" and _word(ws, i - 1) != "was"


def _to_do(ws: list[str], i: int) -> int | None:
    """Where a "to do" that starts at word `i` ends: zu gehen, or einzukaufen in one word."""
    if ws[i] == "zu" and _infinitive(_word(ws, i + 1)):
        return i + 2
    joined = next((p for p in PARTICLES if ws[i].startswith(p + "zu")), None)
    if joined and _de_verb(ws[i]) == joined + ws[i][len(joined) + 2 :]:
        return i + 1
    return None


def _infinitive(word: str) -> bool:
    return _de_infinitive(word) or word in _words("sein tun")


def _um_zu(ws: list[str], i: int) -> bool:
    return ws[i] == "um" and any(_to_do(ws, j) for j in range(i + 1, min(len(ws), i + 9)))


def _zu_infinitive(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i in range(len(ws)):
        end = _to_do(ws, i)
        if end and not any(w in _words("um ohne statt anstatt") for w in _before(ws, i)):
            out.append((i, end))
    return out


_MOST = _words(
    "beste besten bester bestes größte größten größter größtes höchste höchsten liebsten"
)
_MOST_LEMMAS_NOT = _words("erst letzt nah")


def _of_all(ws: list[str], i: int) -> bool:
    """The most: größte, schönsten. Nächste, letzte and erste say which one in order."""
    w = ws[i]
    if w in _MOST or w in _words("meiste meisten"):
        return True
    lem = _lemma(w, "de")
    if lem in _MOST_LEMMAS_NOT or lem == w or not w.endswith(("ste", "sten", "ster", "stes")):
        return False
    if lem.endswith(("st", "ste", "en")) or _de_verb(w) == lem and lem.endswith("en"):
        return False  # fest, feste; konnten
    return _word(ws, i - 1) in _words(
        "am der die das den dem des mein meine dein deine sein seine ihr ihre unser unsere"
    )


_MORE = _words("mehr weniger besser lieber größer älter jünger höher näher teurer eher öfter")


def _more(word: str) -> bool:
    if word in _MORE:
        return True
    lem = _lemma(word, "de")
    return word == lem + "er" or (lem != word and word.endswith("er") and lem in _QUALITIES)


def _comparative(ws: list[str], i: int) -> bool:
    """A describing word with -er before als: neuer als. Without als, neuer is also "a new one"."""
    than = "als" in ws[i + 1 : i + 5]
    return _more(ws[i]) and (than or ws[i] in _words("größer kleiner älter jünger besser"))


def _hurts(ws: list[str], i: int) -> bool:
    if ws[i] in _words("wehtut wehtun wehgetan"):
        return True
    return ws[i] == "weh" and any(w in _words("tut tun tat taten") for w in _before(ws, i))


def _relative(ws: list[str], i: int) -> bool:
    """Der, die, das after a noun, with no noun of its own after it: der Hund, der bellt."""
    named = _words(
        "der die das den dem ein eine einen einem mein meine meinen dein deine kein keine"
    )
    if ws[i] not in _words("der die das den dem denen dessen deren") or i < 2 or i + 2 >= len(ws):
        return False
    noun = _word(ws, i - 1)
    has_article = bool({_word(ws, i - 2), _word(ws, i - 3)} & named)
    return has_article and _noun(noun) and _de_noun_after(ws, i) is None


FINDERS: dict[str, Finder] = {
    "de.sein": _each(_sein),
    "de.present": _each(_present),
    "de.du_sie": _each(lambda ws, i: ws[i] == "du" or _sie_polite(ws, i)),
    "de.articles": _each(_article),
    "de.possessive": _each(_possessive),
    "de.haben": _each(_haben),
    "de.moegen": _marker(_words("mag magst mögen mögt")),
    "de.nicht": _marker(_words("nicht")),
    "de.plural": _plural,
    "de.kein": _marker(_words("kein keine keinen keinem keiner keines")),
    "de.es_gibt": _es_gibt,
    "de.place": _place,
    "de.adjectives": _each(_adjective),
    "de.zum_zur": _each(_zum),
    "de.gerade": _each(_gerade),
    "de.gern": _each(_gern),
    "de.dass": _each(_dass(False)),
    "de.dieser": _marker(_THESE),
    "de.ihn_sie_es": _each(_it),
    "de.es_ist": _es_ist,
    "de.mir_ist": _mir_ist,
    "de.separable": _each(_split_off),
    "de.reflexive": _each(_reflexive),
    "de.imperative": _each(_command),
    "de.man_kann": _pair(_words("man"), _MAY | _words("kann")),
    "de.fuer": _each(_was_fuer),
    "de.um_zu": _each(_um_zu),
    "de.superlative": _each(_of_all),
    "de.tut_weh": _each(_hurts),
    "de.relative": _each(_relative),
    "de.comparative": _each(_comparative),
    "de.zu_infinitive": _zu_infinitive,
    "de.hoffe_dass": _each(_dass(True)),
    "de.wenn": _marker(_words("wenn")),
}
