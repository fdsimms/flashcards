"""Grammar points for French's course (docs/read-and-listen/architecture.md, Grammar). Added on
25 December 2026.

French's tenses (the passé composé, the imperfect, the future and the rest) are in
grammar_europe.py, found by their endings. These are the points a course teaches beside them, and
most are small words with more than one job: le is "the" and "him", en is "some of it" and "in",
du is "some" and "of the", plus is "more" and "not anymore". Each is told apart by the words
around it, and one that can't be is left out rather than guessed.

The words come as the checker splits them: l'homme is l' and homme, while est-ce, a-t-il and
lève-toi are one word each. `FINDERS` is each point's finder by id, for grammar.py to join to the
point in grammar_points.json; this module doesn't import grammar.py, so the two don't import each
other.
"""

from collections.abc import Callable

from franki_reader.grammar_europe import (
    _FR_ALLER,
    _FR_AVOIR,
    _FR_DETERMINERS,
    _FR_ETRE,
    _FR_PARTICIPLE_IRREGULAR,
    _FR_SUBJUNCTIVE,
    Finder,
    Span,
    _aux_then,
    _fr_conditional,
    _fr_etre_perfect,
    _fr_future,
    _fr_imperfect,
    _fr_participle,
    _fr_verb,
    _known,
    _lemma,
    _words,
)


def _each(test: Callable[[list[str], int], bool]) -> Finder:
    return lambda ws: [(i, i + 1) for i in range(len(ws)) if test(ws, i)]


def _marker(markers: frozenset[str]) -> Finder:
    return _each(lambda ws, i: ws[i] in markers)


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


_SUBJECTS = _words("je j' tu il elle on nous vous ils elles ça qui")
# These come before nothing but a verb and its pronouns; elle and nous are also "her" and "us".
_ALWAYS_A_SUBJECT = _words("je j' tu il on ils")
_CLITICS = _words("me m' te t' se s' le la l' les lui leur nous vous y en")
_NE = _words("ne n'")
_SMALL = _SUBJECTS | _NE | _CLITICS | _words("et mais ou où que qu' si oui non")
_QUE = _words("que qu'")
_ASKED = _words("je tu il elle on nous vous ils elles t")
_ADVERBS = _words(
    "pas plus jamais très trop si vraiment assez peu encore toujours aussi bien moins"
)
_NAMED = _words(
    "le la les l' un une des du au aux mon ma mes ton ta tes son sa ses notre nos votre vos leur",
    "leurs ce cet cette ces quelques plusieurs",
)
_NUMBERS = _words("deux trois quatre cinq six sept huit neuf dix onze douze quinze vingt cent")
_LENGTHS = _words(
    "jour jours semaine semaines mois an ans année années heure heures minute minutes",
    "longtemps moment",
)

# Infinitives, for the words before one: "le prendre" is "take it", but "le verre" and "la mer"
# are things. Those in -re are listed, since most words that end like them are nouns.
_INFINITIVES_IN_RE = _words(
    "être faire refaire dire lire relire écrire boire croire prendre apprendre comprendre",
    "surprendre reprendre vendre rendre attendre entendre descendre perdre répondre défendre",
    "mettre permettre promettre remettre plaire rire sourire conduire traduire construire vivre",
    "suivre connaître reconnaître naître éteindre peindre rejoindre battre cuire",
)
_NOT_INFINITIVES = _words(
    "mer hiver fer ver cher hier amer dîner déjeuner premier dernier plaisir avenir loisir",
    "souvenir soir bonsoir noir fier pouvoir devoir trottoir miroir tiroir",
)


def _infinitive(word: str) -> bool:
    if word in _INFINITIVES_IN_RE | {"goûter"}:
        return True
    if word == "" or word in _NOT_INFINITIVES or _lemma(word, "fr") != word:
        return False
    if word.endswith(("ir", "oir")):
        return _known(word, "fr")
    # A noun in -er (papier, quartier) has no verb form in -ez.
    return word.endswith("er") and _known(word[:-1] + "z", "fr")


# Infinitives that are a thing as often (le dîner, le pouvoir), and neiger, which has no -ez form.
_ALSO_INFINITIVES = _words("pouvoir devoir dîner déjeuner souvenir neiger")


def _verb(word: str) -> str | None:
    """The infinitive this word is a conjugated form of, or None: frères and dîners are things,
    though what they come from ends like a verb."""
    lem = _fr_verb(word)
    if lem is None or word in (lem + "s", "copine"):
        return None
    return lem if _infinitive(lem) or lem in _ALSO_INFINITIVES else None


def _after_subject(ws: list[str], i: int) -> bool:
    """Whether the word follows who does it, with only ne and the pronouns between them: je ne la
    ferme. Then la is "it" and ferme a verb, though both have another job."""
    j = i - 1
    while j >= 0 and ws[j] in _NE | _CLITICS and ws[j] not in _SUBJECTS:
        j -= 1
    return j >= 0 and ws[j] in _SUBJECTS


_PRESENT_IRREGULAR = _words(
    "vais vas va vont fais fait faites font dis dit dites peux peut veux veut lis lit mets bois",
    "finis cours court sors sort pars part",
)
# A participle that is a present form as well: il dit, il fait, il écrit.
_ALSO_PRESENT = _words("fait dit écrit")
_PRESENT_ENDINGS = ("e", "es", "ons", "ez", "ent", "s", "t", "d", "x")


def _alone(word: str) -> str:
    """A verb without the pronoun a question or a command joins to it: parles-tu, lève-toi."""
    return word.partition("-")[0]


def _asks(word: str) -> bool:
    joined = word.split("-")[1:]
    return joined != [] and word != "rendez-vous" and all(part in _ASKED for part in joined)


def _finite(ws: list[str], i: int) -> bool:
    """A present form: by its lemma, or, for one that is also a noun (je porte, il neige), by the
    word for who does it before it."""
    w = _alone(ws[i])
    if w in _SMALL | _FR_DETERMINERS or ("-" in ws[i] and not _asks(ws[i])):
        return False
    if w in _FR_ETRE | _FR_AVOIR:
        return True
    subject = _after_subject(ws, i) or _asks(ws[i])
    if not subject:
        # With a name or a thing before it, only he, she and they: Marc prend, never prends.
        if w.endswith(("s", "x", "ez")):
            return False
        # After an article it's a noun, with a describing word between them too: une belle montre.
        named = i - 1
        while _quality(_word(ws, named)):
            named -= 1
        if _word(ws, named) in _FR_DETERMINERS | _NUMBERS and not _marked(ws, named):
            return False
    if w in _FR_PARTICIPLE_IRREGULAR - _ALSO_PRESENT or not w.endswith(_PRESENT_ENDINGS):
        return w == "va"
    if w.endswith(("ée", "ées", "és")):  # allée
        return False
    if w in _FR_SUBJUNCTIVE or any(t([w], 0) for t in (_fr_future, _fr_conditional)):
        return False
    if _fr_imperfect([w], 0):
        return False
    if _verb(w) is not None or _word(ws, i - 1) in _ALWAYS_A_SUBJECT:
        return True
    return subject and (
        w in _PRESENT_IRREGULAR or _known(w.removesuffix("s").removesuffix("e") + "er", "fr")
    )


_aux = _aux_then(_FR_AVOIR, _fr_participle, 3, mark="aux", stop=_FR_DETERMINERS)


def _auxiliary(ws: list[str], i: int) -> bool:
    return (i, i + 1) in _aux([_alone(w) for w in ws])


def _in_past(ws: list[str], i: int) -> bool:
    """A participle after avoir: il a dit, with an adverb or two between them."""
    return _fr_participle(ws[i]) and any(
        _alone(_word(ws, j)) in _FR_AVOIR and _auxiliary(ws, j) for j in range(max(0, i - 3), i)
    )


def _present(ws: list[str], i: int) -> bool:
    w = _alone(ws[i])
    if w in _FR_ETRE | _FR_AVOIR | {"plaît"} or not _finite(ws, i) or _in_past(ws, i):
        return False
    if _command(ws, i):
        return False
    after = i + 1
    while _word(ws, after) in _CLITICS | _ADVERBS:
        after += 1
    # "Je vais partir" is the near future.
    return not (w in _FR_ALLER and _infinitive(_word(ws, after)))


# What a command follows when it isn't a line's first word.
_BEFORE_COMMAND = _words("plaît alors et mais non oui")
_TOLD = _words("moi toi le la les lui leur nous y en")


def _command(ws: list[str], i: int) -> bool:
    """A verb with nobody before it, at the start of a line or after ne: attends, ne fume pas."""
    w, _, rest = ws[i].partition("-")
    if rest:
        # Lève-toi, donne-le-moi, but not allons-nous, nor excusez-moi, said as a word of its own.
        joined = rest.split("-")
        if joined == ["vous"]:  # dépêchez-vous, but not allez-vous
            return _verb(w) in _REFLEXIVE
        return all(p in _TOLD for p in joined) and joined != ["nous"] and not w.startswith("excus")
    if w in {"sois", "soyez", "soyons", "aie", "ayez"}:
        return i == 0 or _word(ws, i - 1) in _NE
    first = i
    while first > 0 and ws[first - 1] in _CLITICS:
        first -= 1
    negative = first > 0 and ws[first - 1] in _NE
    first = first - 1 if negative else i
    if first > 0 and ws[first - 1] not in _BEFORE_COMMAND:
        return False
    if w in {"va", "allons", "allez", "écoute", "arrête"}:
        return True
    if w in _SMALL | _FR_DETERMINERS | _FR_ETRE | _FR_AVOIR or not w.endswith(
        ("e", "s", "ons", "ez")
    ):
        return False
    # "Tu manges" but "mange": a verb in -er has no -es form here.
    if w.endswith("es") or w in _FR_PARTICIPLE_IRREGULAR:
        return False
    if _verb(w) is not None:
        return not _fr_imperfect([w], 0)
    # Porte and ferme are things too, so one of those is a verb only before what it's done to.
    also_noun = w in _PRESENT_IRREGULAR or _known(w.removesuffix("e") + "er", "fr")
    return also_noun and (negative or _word(ws, i + 1) in _FR_DETERMINERS | {"pas"})


def _marked(ws: list[str], i: int) -> bool:
    """The "it" and "them" of le, la, l' and les, not "the"."""
    if ws[i] not in _words("le la l' les"):
        return False
    before, after = _word(ws, i - 1), _word(ws, i + 1)
    if before in (_SUBJECTS - {"qui"}) | _NE | _words("me m' te t' se s'"):
        return True
    if after in _words("lui leur y en") or after in _FR_AVOIR | _FR_ETRE:
        return True
    if _infinitive(after) or before == "qui":
        return True
    # "Marc le prend": a verb form that is nothing else. "Le fait" is also "the fact".
    return after not in _words("fait montre") and _finite([*ws[:i], *ws[i + 1 :]], i)


_THINGS_JOINED = ("-le", "-la", "-les", "-le-moi", "-la-moi", "-les-moi")


def _le_la(ws: list[str], i: int) -> bool:
    return _marked(ws, i) or (ws[i].endswith(_THINGS_JOINED) and _command(ws, i))


def _article(ws: list[str], i: int) -> bool:
    if ws[i] in {"un", "une"}:
        return _word(ws, i + 1) not in {"", "peu"}
    if i > 0 and _de_la(ws, i - 1) and _some(ws, i - 1):
        return False
    return ws[i] in _words("le la l' les") and _word(ws, i + 1) != "" and not _marked(ws, i)


def _their(ws: list[str], i: int) -> bool:
    """Leur is "to them" before a verb: je leur parle."""
    return ws[i] != "leur" or not (_after_subject(ws, i) or _infinitive(_word(ws, i + 1)))


# What avoir takes for a feeling, which isn't having a thing.
_FEELINGS = _words("froid chaud faim soif sommeil peur raison tort honte")
_NOT_HAVING = _FEELINGS | _words("besoin envie mal hâte lieu")


def _skip(ws: list[str], i: int, between: frozenset[str]) -> int:
    while _word(ws, i) in between or ws[i : i + 2] == ["un", "peu"]:
        i += 1
    return i


def _have(ws: list[str], i: int) -> bool:
    if _alone(ws[i]) not in _FR_AVOIR or "y" in ws[max(0, i - 2) : i] or _auxiliary(ws, i):
        return False
    return _word(ws, _skip(ws, i + 1, _ADVERBS)) not in _NOT_HAVING


_NOT_PAS = _words("un le ce mon son chaque")


def _around(last: str) -> Finder:
    """Ne and the word that goes with it, each its own span: ne veux pas."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            if w != last or _word(ws, i - 1) in _NOT_PAS:
                continue
            ne = next((j for j in range(i - 1, max(-1, i - 6), -1) if ws[j] in _NE), None)
            if last == "plus":
                # Without ne, plus is "more"; "ne ... pas plus" is "not more", and "non plus"
                # "either".
                before = _word(ws, i - 1)
                if ne is None or "pas" in ws[ne:i] or before in _words("non de le la les"):
                    continue
            if ne is not None:
                out.append((ne, ne + 1))
            out.append((i, i + 1))
        return out

    return find


_NOT_PLURAL = _words("plus moins fois mois après très alors")
_COUNTED = _NUMBERS | _words(
    "les des mes tes ses nos vos leurs ces quelques plusieurs aux beaucoup"
)


def _plural(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        j = i + 1
        if w == "beaucoup" and _word(ws, j) in {"de", "d'"}:
            j += 1
        noun = "" if _word(ws, j) in _SMALL else _word(ws, j)
        if w not in _COUNTED or noun in _NOT_PLURAL or not noun.endswith(("s", "x")):
            continue
        if not _marked(ws, i):
            out.append((i, j + 1))
    return out


# Verbs that take de before a thing, so "du" after one is "of the" or "from the".
_OF_VERBS = _words(
    "venir revenir parler sortir partir rentrer descendre arriver profiter servir occuper",
    "souvenir rêver dépendre changer",
)


def _some(ws: list[str], i: int) -> bool:
    """Whether du, de la or des is "some": at the start of a line, after a verb, or after et. After
    a noun it's "of the": la porte du jardin."""
    before = _word(ws, i - 1)
    if before in {"", "avec", "encore", "déjà", "aussi", "que", "qu'", "voilà", "voici", "faut"}:
        return True
    if before in {"et", "ou", "ni"}:
        return any(w in _words("du des de") and _some(ws, j) for j, w in enumerate(ws[: i - 1]))
    verb = _alone(before)
    lemma = _verb(verb) or verb
    if lemma in _OF_VERBS:
        return False
    if verb in _FR_ETRE:
        return _word(ws, i - 2) in _words("c' ce")
    return _infinitive(verb) or _finite(ws, i - 1) or _fr_participle(verb) or _wanted(verb)


def _wanted(word: str) -> bool:
    return any(t([word], 0) for t in (_fr_conditional, _fr_imperfect, _fr_future))


def _de_la(ws: list[str], i: int) -> bool:
    """De la or de l' before a thing: in "j'ai besoin de la voir", la is "her"."""
    after = _word(ws, i + 2)
    return (
        ws[i] == "de"
        and ws[i + 1 : i + 2] in (["la"], ["l'"])
        and after != ""
        and not _infinitive(after)
    )


def _partitive(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        after = _word(ws, i + 1)
        if w in {"pas", "plus"} and after in {"de", "d'"}:
            # Pas de pain, but not "je n'ai pas de..." a verb, nor "plus de cent", more than.
            said = ws[max(0, i - 4) : i]
            none = w == "pas" or (any(j in _NE for j in said) and "pas" not in said)
            if none and not _infinitive(_word(ws, i + 2)):
                out.append((i, i + 2))
        elif w in {"du", "des"} and after and _some(ws, i):
            out.append((i, i + 1))
        elif _de_la(ws, i) and _some(ws, i):
            out.append((i, i + 2))
    return out


_SET_AU = _words("revoir moins fait")


def _to_the(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        after = _word(ws, i + 1)
        if w in {"au", "aux"} and after not in _SET_AU:
            out.append((i, i + 1))
        elif w == "à" and after in {"la", "l'"} and not _infinitive(_word(ws, i + 2)):
            out.append((i, i + 2))
        elif w in {"du", "des"} and after and not _some(ws, i):
            out.append((i, i + 1))
        elif _de_la(ws, i) and not _some(ws, i):
            out.append((i, i + 2))
    return out


def _there_is(ws: list[str]) -> list[Span]:
    """Il y a, not "il y a deux ans", two years ago."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        has = i + 2 if _word(ws, i + 1) == "en" else i + 1
        if w != "y" or _alone(_word(ws, has)) != "a":
            continue
        length = _skip(ws, has + 1, _NUMBERS | _words("un une quelques"))
        if _word(ws, length) in _LENGTHS or _auxiliary(ws, has):
            continue
        start = i
        while start > 0 and ws[start - 1] in _NE | {"il"}:
            start -= 1
        out.append((start, has + 1))
    return out


def _where(ws: list[str], i: int) -> bool:
    """Dans la cuisine, but not dans deux jours, in two days."""
    if ws[i] == "dans":
        return _word(ws, _skip(ws, i + 1, _NUMBERS | _words("un une quelques"))) not in _LENGTHS
    return ws[i] in {"sur", "sous"} and _word(ws, i + 1) != ""


_QUALITIES = _words(
    "nouveau vieux beau grand petit bon mauvais jeune joli moche cher rouge noir blanc bleu vert",
    "jaune gris marron long court haut bas propre sale intéressant difficile facile",
    "célèbre fort rapide lent froid chaud délicieux dangereux neuf",
)
_QUALITY_FORMS = _words(
    "nouvel nouvelle nouvelles vieil vieille vieilles bel belle belles bonne bonnes blanche",
    "blanches longue longues basse basses chère chères délicieuse délicieuses dangereuse neuve",
    "dangereuses neuves mauvaise mauvaises grande grandes petite petites",
)
_WEATHER = _words("froid chaud beau mauvais frais bon doux nuit jour soleil gris")
_MAKES = _words("fait fait-il faisait fera ferait faire")


def _quality(word: str) -> bool:
    if word in _QUALITIES | _QUALITY_FORMS:
        return True
    return word != "" and _lemma(word, "fr") in _QUALITIES


def _adjective(ws: list[str], i: int) -> bool:
    """A describing word beside what it describes: not froid in "I'm cold" or "it's cold out"."""
    if not _quality(ws[i]):
        return False
    if _word(ws, i + 1) in {"déjeuner", "déjeuners"}:
        return False
    said = i - 1
    while said >= 0 and (ws[said] in _ADVERBS or ws[said : said + 2] == ["un", "peu"]):
        said -= 1
    before = _word(ws, said)
    return before != "" and _alone(before) not in _FR_AVOIR | _MAKES


def _question(ws: list[str]) -> list[Span]:
    return [
        (i, i + 2) for i in range(len(ws) - 1) if ws[i] == "est-ce" and ws[i + 1] in _QUE | {"qui"}
    ]


def _on(ws: list[str], i: int) -> bool:
    return ws[i] == "on" or ws[i].endswith("-on")


_THINK = _words("pense penses pensons pensez pensent crois croit croyons croyez croient")


def _think(ws: list[str]) -> list[Span]:
    return [(i, i + 2) for i in range(len(ws) - 1) if ws[i] in _THINK and ws[i + 1] in _QUE]


# "Ce que", "ce sont" and "ce n'est pas" are "what" and "it".
_NOT_THIS = _QUE | _NE | _words("qui dont sont serait sera était soit")
_THIS_ONE = _words("celui-ci celui-là celle-ci celle-là ceux-ci ceux-là celles-ci celles-là")


def _demonstrative(ws: list[str], i: int) -> bool:
    if ws[i] == "ce":
        return _word(ws, i + 1) not in _NOT_THIS | {""}
    return ws[i] in _words("cet cette ces") | _THIS_ONE


def _after(first: frozenset[str], last: frozenset[str]) -> Finder:
    """One of `first`, any adverbs, then one of `last`, as one span: fait très froid."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            j = _skip(ws, i + 1, _ADVERBS)
            if (w in first or _alone(w) in first) and _word(ws, j) in last:
                out.append((i, j + 1))
        return out

    return find


def _hurts(ws: list[str]) -> list[Span]:
    """J'ai mal, but not "j'ai mal dormi", I slept badly."""
    have = _FR_AVOIR | _words("avait avais avoir aura")
    spans = _after(have, frozenset({"mal"}))(ws)
    return [(a, b) for a, b in spans if not _fr_participle(_word(ws, b))]


# Verbs often said with se. After any other, me and te are "me" and "you": tu peux me voir ?
_REFLEXIVE = _words(
    "lever réveiller coucher habiller laver doucher reposer dépêcher amuser promener asseoir",
    "sentir marier perdre tromper souvenir occuper préparer brosser maquiller raser détendre",
    "arrêter ennuyer inquiéter énerver taire baigner entraîner endormir déshabiller",
)
_ITSELF = {
    "me": "je", "m'": "je", "te": "tu", "t'": "tu", "nous": "nous", "vous": "vous",
}  # fmt: skip


def _reflexive(ws: list[str]) -> list[Span]:
    """Je me lève: the small word is the same person as who does it. Je m'appelle is left out: it's
    learned as a phrase from the first day."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        after = _word(ws, i + 1)
        if not after or (_verb(after) or after) == "appeler":
            continue
        if w in {"se", "s'"}:
            # S'il is "if he", and s'il te plaît "please".
            if after not in {"il", "ils"}:
                out.append((i, i + 2))
        elif w in _ITSELF:
            who = i - 2 if _word(ws, i - 1) in _NE else i - 1
            # "Nous nous" and "vous vous": the first is who does it.
            itself = _word(ws, who) == _ITSELF[w] and _word(ws, i + 1) not in _NE
            if itself or (after in _REFLEXIVE and w in _words("me m' te t' nous vous")):
                out.append((i, i + 2))
    return out


def _must(ws: list[str]) -> list[Span]:
    pairs = {"il": _words("faut fallait faudra faudrait"), "on": _words("peut pouvait pourra")}
    out: list[Span] = []
    for i, w in enumerate(ws):
        j = _skip(ws, i + 1, _NE)
        if w in pairs and _word(ws, j) in pairs[w]:
            out.append((i, j + 1))
    return out


def _some_of_it(ws: list[str], i: int) -> bool:
    """En before a verb: j'en veux. En France, en voiture and en train de are "in" and "by"."""
    if ws[i].endswith("-en"):
        return _command(ws, i)
    if ws[i] != "en":
        return False
    before, after = _word(ws, i - 1), _word(ws, i + 1)
    if before in _SUBJECTS | _NE | _words("y m' t' lui leur"):
        return True
    return _infinitive(after)


def _for(ws: list[str], i: int) -> bool:
    return ws[i] == "pour" and _word(ws, i + 1) not in {"", "cent"}


_MOST = _words("plus moins mieux meilleur meilleure meilleurs meilleures pire pires")


def _superlative(ws: list[str]) -> list[Span]:
    return [
        (i, i + 2)
        for i in range(len(ws) - 1)
        if ws[i] in _words("le la les") and ws[i + 1] in _MOST
    ]


# A que that isn't "than": parce que, est-ce que, je pense que, ce que.
_NOT_THAN = _words("parce est-ce ce dit sais") | _THINK
_MORE = _MOST | _words("aussi autant même")


def _comparative(ws: list[str]) -> list[Span]:
    of_all = {i for a, b in _superlative(ws) for i in range(a, b)}
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _MORE - {"même"} or i in of_all or _word(ws, i - 1) in {"non", "moi", "toi"}:
            continue
        window = range(i + 1, min(len(ws), i + 6))
        than = next((j for j in window if ws[j] in _QUE), None)
        if than is not None and ws[than - 1] not in _NOT_THAN:
            out += [(i, i + 1), (than, than + 1)]
    return out


_SOMEONE = _words("celui celle ceux celles quelqu'un")


def _relative(ws: list[str], i: int) -> bool:
    """Que and qui after a thing or a person, which has an article or the like before it."""
    if ws[i] not in _QUE | {"qui"}:
        return False
    before = _word(ws, i - 1)
    if before in _SOMEONE or (before == "chose" and _word(ws, i - 2) in {"quelque", "la", "une"}):
        return True
    if before in _SMALL | _NAMED | _words("parce est-ce ce avec à pour de chez") | _THINK:
        return False
    of_all = {j for a, b in _superlative(ws) for j in range(a, b)}
    if any(ws[j] in _MORE and j not in of_all for j in range(max(0, i - 5), i)):
        return False  # plus grand que
    named = next((j for j in range(i - 2, max(-1, i - 6), -1) if ws[j] in _NAMED), None)
    if named is None or _marked(ws, named) or _finite(ws, i - 1):
        return False
    # "Je dis à ma sœur que je viens": what's said, not which sister.
    if any((_verb(w) or w) in _words("dire dis dit répondre expliquer") for w in ws[:named]):
        return False
    return not any(_after_subject(ws, j) and _finite(ws, j) for j in range(named, i))


def _because(ws: list[str]) -> list[Span]:
    return [(i, i + 2) for i in range(len(ws) - 1) if ws[i] == "parce" and ws[i + 1] in _QUE]


_AFTER_IF = _SUBJECTS | _NAMED | _words("c' ça cela ce")


def _if(ws: list[str], i: int) -> bool:
    """If, not "so" (si beau) or the yes that answers a "not" (mais si)."""
    after = _word(ws, i + 1)
    if ws[i] == "s'":
        return after in {"il", "ils"} and _word(ws, i + 3) != "plaît"
    return ws[i] == "si" and after in _AFTER_IF


def _straight(find: Finder) -> Finder:
    """The same finder for a line typed with curly apostrophes (j’ai)."""
    return lambda ws: find([w.replace("’", "'") for w in ws])


def _being(ws: list[str], i: int) -> bool:
    """Suis, est, sont: not the one a past is made with (il est parti), nor est-ce que."""
    if ws[i] == "est-ce":
        return _word(ws, i + 1) not in _QUE
    in_past = any(a <= i < b for a, b in _fr_etre_perfect(ws))
    return _alone(ws[i]) in _FR_ETRE and not in_past


def _you(ws: list[str], i: int) -> bool:
    """The vous of s'il vous plaît is a set phrase, and the second of vous vous levez "yourself"."""
    if ws[i] in {"tu", "vous"}:
        return _word(ws, i + 1) != "plaît" and _word(ws, i - 1) != "vous"
    return _asks(ws[i]) and ws[i].endswith(("-tu", "-vous")) and not _command(ws, i)


_FINDERS: dict[str, Finder] = {
    "fr.etre": _each(_being),
    "fr.present": _each(_present),
    "fr.tu_vous": _each(_you),
    "fr.articles": _each(_article),
    "fr.possessive": _each(
        lambda ws, i: (
            ws[i] in _words("mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs")
            and _their(ws, i)
        )
    ),
    "fr.avoir": _each(_have),
    "fr.aimer": _marker(_words("aime aimes aimons aimez aiment")),
    "fr.ne_pas": _around("pas"),
    "fr.plural": _plural,
    "fr.partitive": _partitive,
    "fr.il_y_a": _there_is,
    "fr.dans_sur": _each(_where),
    "fr.adjectives": _each(_adjective),
    "fr.aller_a": _to_the,
    "fr.est_ce_que": _question,
    "fr.on": _each(_on),
    "fr.je_pense_que": _think,
    "fr.chez": _marker(_words("chez")),
    "fr.demonstratives": _each(_demonstrative),
    "fr.le_la": _each(_le_la),
    "fr.il_fait": _after(_MAKES, _WEATHER),
    "fr.avoir_froid": _after(_FR_AVOIR | _words("avait avais avoir aura"), _FEELINGS),
    "fr.reflexive": _reflexive,
    "fr.imperative": _each(_command),
    "fr.il_faut": _must,
    "fr.en": _each(_some_of_it),
    "fr.pour": _each(_for),
    "fr.superlative": _superlative,
    "fr.avoir_mal": _hurts,
    "fr.depuis": _marker(_words("depuis")),
    "fr.relative": _each(_relative),
    "fr.parce_que": _because,
    "fr.ne_plus": _around("plus"),
    "fr.comparative": _comparative,
    "fr.si": _each(_if),
}

FINDERS: dict[str, Finder] = {pid: _straight(find) for pid, find in _FINDERS.items()}
