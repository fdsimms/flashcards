"""Grammar points for Spanish (docs/read-and-listen/architecture.md, Grammar).

Each finder takes a line's words, lowercased (grammar.words), and returns the spans that use the
point. The tenses are found by their endings, with simplemma confirming the word is a form of a
verb; the rest by their own small words, and where a small word has two jobs (la is "the" and
"her") by what comes after it. Close but not perfect: a form two tenses share counts as neither.

`FINDERS` is each point's finder by id, for grammar.py to join to the point in grammar_points.json;
this module doesn't import grammar.py, so the two don't import each other.
"""

import re
from collections.abc import Callable

Span = tuple[int, int]
Finder = Callable[[list[str]], list[Span]]


def _lemma(word: str) -> str:
    from franki_reader.spaced import lemma  # loads simplemma, so only when Spanish is checked

    return lemma(word, "es")


def _verb_lemma(word: str) -> str | None:
    """The infinitive this word is a conjugated form of, or None."""
    lem = _lemma(word)
    return lem if lem != word and lem.endswith(("ar", "er", "ir")) else None


def _each(test: Callable[[list[str], int], bool]) -> Finder:
    return lambda ws: [(i, i + 1) for i in range(len(ws)) if test(ws, i)]


_PARTICIPLE_IRREGULAR = frozenset(
    [
        "escrito",
        "visto",
        "hecho",
        "dicho",
        "puesto",
        "vuelto",
        "roto",
        "abierto",
        "muerto",
        "cubierto",
        "descubierto",
        "devuelto",
        "resuelto",
        "impreso",
        "satisfecho",
        "deshecho",
        "frito",
    ]
)


def _participle(word: str) -> bool:
    # A regular one is a form of a verb: ruido and pescado, nouns that end like one, aren't.
    return word in _PARTICIPLE_IRREGULAR or (
        word.endswith(("ado", "ido", "ído")) and _verb_lemma(word) is not None
    )


def _after_aux(aux: frozenset[str]) -> Finder:
    def find(ws: list[str]) -> list[Span]:
        return [(i, i + 2) for i in range(len(ws) - 1) if ws[i] in aux and _participle(ws[i + 1])]

    return find


# A verb with a pronoun on its end: levantarme, comprarlo, diciéndola.
_GOES_BACK = re.compile(r"^(\w+(?:ar|er|ir|ír))(?:me|te|se|nos)$")
_WITH_OBJECT = re.compile(
    r"(?:ar|er|ir|ár|ér|ír|ando|iendo|ándo|iéndo)(?:me|te|se|nos)?(?:lo|la|los|las)$"
)


def _known(word: str) -> bool:
    import simplemma

    return bool(simplemma.is_known(word, lang="es", low_memory=True))


_HABER_PRESENT = frozenset({"he", "has", "ha", "hemos", "habéis", "han"})
_HABER_IMPERFECT = frozenset({"había", "habías", "habíamos", "habíais", "habían"})

_GERUND = re.compile(r"(ando|iendo|yendo|ándo\w+|iéndo\w+|yéndo\w+)$")


def _progressive(ws: list[str]) -> list[Span]:
    return [
        (i, i + 2)
        for i in range(len(ws) - 1)
        # A form of a verb: blando and cuando only end in -ando.
        if _GERUND.search(ws[i + 1]) and _lemma(ws[i]) == "estar" and _verb_lemma(ws[i + 1])
    ]


# Future and conditional are built on the infinitive (hablar-é) or one of these stems.
_IRREGULAR_STEMS = frozenset(
    [
        "tendr",
        "pondr",
        "saldr",
        "vendr",
        "valdr",
        "podr",
        "querr",
        "sabr",
        "cabr",
        "habr",
        "har",
        "dir",
        "ir",
    ]
)
_FUTURE_ENDINGS = ("emos", "éis", "ás", "án", "é", "á")
_CONDITIONAL_ENDINGS = ("íamos", "íais", "ías", "ían", "ía")


def _built_on_stem(word: str, endings: tuple[str, ...]) -> bool:
    for ending in endings:
        if word.endswith(ending):
            stem = word[: -len(ending)]
            return stem in _IRREGULAR_STEMS or (len(stem) > 2 and stem == _lemma(word))
    return False


def _future(ws: list[str], i: int) -> bool:
    return _built_on_stem(ws[i], _FUTURE_ENDINGS)


def _conditional(ws: list[str], i: int) -> bool:
    return _built_on_stem(ws[i], _CONDITIONAL_ENDINGS)


def _in_pluperfect(ws: list[str], i: int) -> bool:
    return ws[i] in _HABER_IMPERFECT and i + 1 < len(ws) and _participle(ws[i + 1])


_IMPERFECT_IRREGULAR = frozenset(
    [
        "era",
        "eras",
        "éramos",
        "erais",
        "eran",
        "iba",
        "ibas",
        "íbamos",
        "ibais",
        "iban",
        "veía",
        "veías",
        "veíamos",
        "veían",
    ]
)


def _imperfect(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _IMPERFECT_IRREGULAR:
        return True
    if _in_pluperfect(ws, i) or _conditional(ws, i):
        return False
    lem = _verb_lemma(w)
    if lem is None:
        return False
    if lem.endswith("ar"):
        return w.endswith(("ábamos", "abais", "abas", "aban", "aba"))
    return w.endswith(_CONDITIONAL_ENDINGS)


_PRETERITE_IRREGULAR = frozenset(
    [
        "fui",
        "fuiste",
        "fue",
        "fuimos",
        "fuisteis",
        "fueron",
        "di",
        "diste",
        "dio",
        "dimos",
        "disteis",
        "dieron",
        "vi",
        "viste",
        "vio",
        "vimos",
        "vieron",
        "hubo",
        "dijeron",
        "trajeron",
        "condujeron",
        "produjeron",
    ]
)
# Strong preterites: tuv-e, hic-imos, quis-ieron. Not vin-o, which is also "wine".
_PRETERITE_STRONG = re.compile(
    r"^(tuv|estuv|anduv|pud|pus|quis|sup|vin|hic|hiz|dij|traj|conduj|produj|hub)"
    r"(e|o|imos|isteis|iste|ieron|eron)$"
)
_PRETERITE_ENDINGS = ("asteis", "aste", "aron", "isteis", "iste", "ieron", "ió", "ó", "é", "í")
_NOT_PRETERITE = frozenset({"esté", "dé", "sé", "vino"})


def _preterite(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _NOT_PRETERITE:
        return False
    if w in _PRETERITE_IRREGULAR or _PRETERITE_STRONG.match(w):
        return True
    if _future(ws, i):
        return False
    return w.endswith(_PRETERITE_ENDINGS) and _verb_lemma(w) is not None


_SUBJUNCTIVE_IRREGULAR = frozenset(
    [
        "sea",
        "seas",
        "seamos",
        "sean",
        "vaya",
        "vayas",
        "vayamos",
        "vayan",
        "haya",
        "hayas",
        "hayamos",
        "hayan",
        "esté",
        "estés",
        "estemos",
        "estén",
        "dé",
        "des",
        "demos",
        "den",
        "sepa",
        "sepas",
        "sepamos",
        "sepan",
        "quepa",
        "quepas",
        "quepan",
    ]
)
# Indicative forms with subjunctive-looking endings: ir and haber.
_NOT_SUBJUNCTIVE = frozenset({"va", "vas", "van", "vamos", "ha", "has", "han"})
_IMPERFECT_SUBJUNCTIVE = re.compile(
    r"(áramos|arais|aras|aran|ara|ásemos|aseis|ases|asen|ase|"
    r"iéramos|ierais|ieras|ieran|iera|iésemos|ieseis|ieses|iesen|iese)$"
)
_IMPERFECT_SUBJUNCTIVE_IRREGULAR = re.compile(
    r"^(fu|dij|traj|conduj|produj)(eras|éramos|erais|eran|era|ese|eses|ésemos|esen)$"
)
# "fuera" alone is usually "outside"; "para" is a preposition.
_NOT_IMPERFECT_SUBJUNCTIVE = frozenset({"fuera", "para"})


def _imperfect_subjunctive(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _NOT_IMPERFECT_SUBJUNCTIVE:
        return False
    if _IMPERFECT_SUBJUNCTIVE_IRREGULAR.match(w):
        return True
    return bool(_IMPERFECT_SUBJUNCTIVE.search(w)) and _verb_lemma(w) is not None


def _present_subjunctive(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _SUBJUNCTIVE_IRREGULAR:
        return True
    if w in _NOT_SUBJUNCTIVE or w in _NOT_IMPERFECT_SUBJUNCTIVE or w in _HABER_IMPERFECT:
        return False
    if _GOES_BACK.match(w) or _WITH_OBJECT.search(w):  # levantarme, comprarla
        return False
    if w.endswith(("ida", "idas", "ada", "adas") + _CONDITIONAL_ENDINGS):
        return False
    # hablaste is the preterite and hablaremos the future, though both end like a subjunctive.
    if _imperfect(ws, i) or _conditional(ws, i) or _imperfect_subjunctive(ws, i):
        return False
    if _preterite(ws, i) or _future(ws, i):
        return False
    lem = _verb_lemma(w)
    if lem is None:
        return False
    # The vowel swaps: -ar verbs take e (hable), -er and -ir verbs take a (coma, viva).
    if lem.endswith("ar"):
        return w.endswith(("emos", "éis", "es", "en", "e"))
    return w.endswith(("amos", "áis", "as", "an", "a"))


def _words(*groups: str) -> frozenset[str]:
    return frozenset(w for g in groups for w in g.split())


def _marker(markers: frozenset[str]) -> Finder:
    return _each(lambda ws, i: ws[i] in markers)


def _then(first: frozenset[str], between: frozenset[str], last: Callable[[str], bool]) -> Finder:
    """One of `first`, any of `between`, then a word `last` accepts, as one span."""

    def find(ws: list[str]) -> list[Span]:
        out: list[Span] = []
        for i, w in enumerate(ws):
            j = i + 1
            while w in first and j < len(ws) and ws[j] in between:
                j += 1
            if w in first and j < len(ws) and last(ws[j]):
                out.append((i, j + 1))
        return out

    return find


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


_NONE: frozenset[str] = frozenset()
_INFINITIVE = ("ar", "er", "ir", "ír")
_SER = _words("soy eres es somos sois son")
_ESTAR = _words("estoy estás está estamos estáis están")
_TENER = _words("tengo tienes tiene tenemos tenéis tienen")
_PRESENT_IRREGULAR = _ESTAR | _words(
    "voy vas va van hago haces hace hacen digo dices dice dicen salgo pongo vengo vienes viene",
    "vienen oigo oyes oye oyen veo ves sé sabes sabe saben doy das conozco puedo puedes puede",
    "pueden quiero quieres quiere quieren",
)
_ARTICLES = _words("el la los las un una unos unas")
_POSSESSIVES = _words("mi mis tu tus su sus nuestro nuestra nuestros nuestras")
_DEMONSTRATIVES = _words(
    "este esta estos estas ese esa esos esas aquel aquella aquellos aquellas esto eso aquello"
)
_OBJECTS = _words("lo la los las")
_VERY = _words("muy tan bastante algo mucho mucha poco poca tanto tanta demasiado un")
_HAVE_NOUNS = _words("frío calor hambre sed sueño miedo prisa razón")


def _verb(word: str) -> bool:
    """A conjugated verb, as far as its form alone shows."""
    return word in _SER | _TENER | _PRESENT_IRREGULAR | _HABER_PRESENT or (
        _verb_lemma(word) is not None and not _participle(word)
    )


def _present(ws: list[str], i: int) -> bool:
    """A present form no other tense shares: hablamos is also "we spoke"."""
    w = ws[i]
    if w in _PRESENT_IRREGULAR:
        return True
    # After an article or "my" it's a noun: la cocina, mi trabajo.
    if _word(ws, i - 1) in _ARTICLES | _POSSESSIVES | _DEMONSTRATIVES and w != "gusta":
        return False
    if w in _SER | _TENER or _command(ws, i) or w.endswith(("amos", "imos", "ada", "ido", "ida")):
        return False
    if not _verb(w) or _GERUND.search(w) or _GOES_BACK.match(w) or _WITH_OBJECT.search(w):
        return False
    lem = _verb_lemma(w)
    if lem is None or any(t(ws, i) for t in (_preterite, _imperfect, _future, _conditional)):
        return False
    if _present_subjunctive(ws, i) or _imperfect_subjunctive(ws, i):
        return False
    if lem.endswith("ar"):
        return w.endswith(("o", "as", "a", "áis", "an"))
    return w.endswith(("o", "es", "e", "emos", "éis", "ís", "en"))


def _article(ws: list[str], i: int) -> bool:
    after = _word(ws, i + 1)
    return ws[i] in _ARTICLES and after != "" and not (ws[i] in _OBJECTS and _verb(after))


def _lo_la(ws: list[str], i: int) -> bool:
    if ws[i] in _OBJECTS:
        return _verb(_word(ws, i + 1))
    return len(ws[i]) > 5 and bool(_WITH_OBJECT.search(ws[i]))


def _have(ws: list[str], i: int) -> bool:
    """Having something: not "have to" (tengo que), nor being cold or hungry (tengo frío)."""
    after = _word(ws, i + 1)
    if after in _VERY and after not in _ARTICLES:
        after = _word(ws, i + 2)
    return ws[i] in _TENER and after != "que" and after not in _HAVE_NOUNS


_COUNTS = _words(
    "los las unos unas dos tres cuatro cinco seis siete ocho nueve diez cien muchos muchas",
    "mis tus sus nuestros nuestras estos estas esos esas",
)
_NOT_PLURAL = _words("más menos demás después tres seis dos además antes")


def _plural(ws: list[str]) -> list[Span]:
    return [
        (i, i + 2)
        for i in range(len(ws) - 1)
        if ws[i] in _COUNTS
        and ws[i + 1].endswith("s")
        and ws[i + 1] not in _NOT_PLURAL
        and not (ws[i] in _OBJECTS and _verb(ws[i + 1]))
    ]


_PLACES = _words(
    "en aquí ahí allí allá acá cerca lejos debajo encima arriba abajo detrás delante atrás",
    "adelante dentro fuera al entre junto frente",
)
_QUALITIES = _words(
    "nuevo viejo grande pequeño bueno malo bonito feo caro barato rojo negro blanco azul verde",
    "alto bajo largo corto joven rico famoso hermoso fuerte limpio sucio interesante difícil fácil",
    "buen gran amarillo gris rápido lento frío caliente",
)
_FEELINGS = _words(
    "contento triste feliz enojado enfermo cansado nervioso preocupado ocupado aburrido emocionado",
    "tranquilo orgulloso solo listo sano bien mal mejor peor loco molesto enamorado confundido",
)


def _of(lemmas: frozenset[str]) -> Callable[[str], bool]:
    """A word that is one of these or a form of one: cansada, nuevos."""

    def test(word: str) -> bool:
        if word in lemmas or _lemma(word) in lemmas:
            return True
        # Its masculine: cansada, which simplemma may give as the verb cansar.
        return re.sub(r"(?:as|os|a)$", "o", word) in lemmas or word.removesuffix("s") in lemmas

    return test


_quality = _of(_QUALITIES)


def _adjective(ws: list[str], i: int) -> bool:
    """A describing word beside what it describes: not frío in "I'm cold" or "it's cold out"."""
    if not _quality(ws[i]):
        return False
    said = i - 2 if _word(ws, i - 1) in _VERY else i - 1
    if ws[i] in _HAVE_NOUNS and _word(ws, said) in _TENER | {"hace"}:
        return False
    return _word(ws, i - 1) not in {"", "más", "menos"} | _TENER | _POSSESSIVES


# Verbs that take a person, who then has a before them.
_PERSON_VERBS = _words(
    "ver llamar ayudar extrañar buscar conocer visitar invitar querer esperar escuchar saludar",
    "abrazar besar cuidar recoger encontrar amar",
)


def _personal_a(ws: list[str]) -> list[Span]:
    return [
        (i, i + 2)
        for i in range(len(ws) - 2)
        if ws[i + 1] in ("a", "al")
        and (ws[i] in _PERSON_VERBS or _lemma(ws[i]) in _PERSON_VERBS)
        and not ws[i + 2].endswith(_INFINITIVE)
    ]


# Verbs often said with me and te. Others are left alone: "te veo" isn't one.
_REFLEXIVE = _words(
    "levantar despertar acostar bañar vestir dormir ir lavar quedar sentar sentir llamar probar",
    "poner quitar divertir casar mudar preocupar caer peinar duchar acordar olvidar enojar cansar",
    "relajar despedir reír maquillar cepillar arreglar enamorar equivocar reunir subir bajar",
)
_REFLEXIVE_ENDING = {
    "me": ("o", "oy", "é", "í", "aba", "ía", "e"),
    "te": ("s", "aste", "iste"),
    "nos": ("mos",),
    "se": ("a", "e", "an", "en", "ó", "ron", "aba", "ía", "ían"),
}


def _reflexive(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        after = _word(ws, i + 1)
        if w in _REFLEXIVE_ENDING and after.endswith(_REFLEXIVE_ENDING[w]):
            # Quedo and cambio are also words of their own, so the verb is read off the ending too.
            known = _lemma(after) in _REFLEXIVE or after.removesuffix("o") + "ar" in _REFLEXIVE
            if (known or after in _IR) and not (
                w == "me" and after.endswith("e") and not _present_subjunctive(ws, i + 1)
            ):
                out.append((i, i + 2))
        elif (joined := _GOES_BACK.match(w)) and joined[1] in _REFLEXIVE:
            out.append((i, i + 1))
    return out


_IR = _words("voy vas va vamos van fui fuiste fue fuimos fueron iba ibas iban vaya vayas vayan")
_COMMANDS = _words(
    "haz pon ven ten dime dame oye mira espera disculpe perdone mire pase oiga diga tome dígame",
    "disculpa perdona siéntese siéntate",
)
_COMMAND_WITH_OBJECT = re.compile(
    r"^(\w*[áéíóú]\w*?[aen])(?:me|te|se|nos)?(?:me|nos|lo|la|los|las)$"
)
_NO_ACCENTS = str.maketrans("áéíóú", "aeiou")


def _command(ws: list[str], i: int) -> bool:
    w = ws[i]
    if w in _COMMANDS:
        # "Mira" and "espera" are also "he looks" and "he waits", so only as a line's first word.
        return i == 0 or w not in {"mira", "espera", "ven"}
    if (told := _COMMAND_WITH_OBJECT.match(w)) and not _WITH_OBJECT.search(w):
        # Llámame is llama and me: without the accent, the command of llamar.
        stem = told[1].translate(_NO_ACCENTS)[:-1]
        return any(_known(stem + e) for e in ("ar", "er", "ir"))
    # "No cortes", "no lo cortes", but not "quiero que no cortes".
    said = i - 1 if _word(ws, i - 1) not in _OBJECTS | {"me", "te", "se", "nos"} else i - 2
    if _word(ws, said) != "no" or _word(ws, said - 1) in {"que", "ojalá", "cuando"}:
        return False
    if not w.endswith(("es", "as")):
        return False
    swapped = ("ar",) if w.endswith("es") else ("er", "ir")
    return any(_known(w[:-2] + e) for e in swapped) or _present_subjunctive(ws, i)


def _se_puede(ws: list[str]) -> list[Span]:
    pairs = {("se", "puede"), ("se", "pueden"), ("se", "podía"), ("se", "podrá"), ("hay", "que")}
    return [(i, i + 2) for i in range(len(ws) - 1) if (ws[i], ws[i + 1]) in pairs]


_SET_PHRASES = _words("qué favor fin supuesto ejemplo suerte desgracia cierto eso lo siempre")


def _superlative(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        a, b = _word(ws, i + 1), _word(ws, i + 2)
        if w in _words("el la los las") and a in _words("más mejor peor mejores peores"):
            out.append((i, i + 2))
        elif w in _words("el la los las") and b == "más" and _word(ws, i + 4) != "que":
            if (last := _word(ws, i + 3)) and last != "que" and not _verb(last):
                out.append((i + 2, i + 3))
        elif w == "lo" and a == "que" and b == "más":
            out.append((i, i + 3))
    return out


def _comparative(ws: list[str]) -> list[Span]:
    of_all = {i for a, b in _superlative(ws) for i in range(a, b)}
    out: list[Span] = []
    for i, w in enumerate(ws):
        if i in of_all:
            continue
        if w in {"más", "menos", "mejor", "peor", "mayor", "menor"}:
            than = next((j for j in range(i + 1, min(len(ws), i + 5)) if ws[j] == "que"), None)
            if than is not None:
                out.append((i, i + 1))
                out.append((than, than + 1))
        elif w in {"tan", "tanto"} and "como" in ws[i + 1 : i + 4]:
            out.append((i, i + 1))
    return out


def _relative(ws: list[str], i: int) -> bool:
    """Que after a noun, which has an article or the like before it: el libro que compré."""
    before = _word(ws, i - 1)
    named = _ARTICLES | _POSSESSIVES | _DEMONSTRATIVES
    compared = {"más", "menos", "mejor", "peor", "mayor", "menor"}
    return (
        ws[i] == "que"
        and _word(ws, i - 2) in named
        and before not in compared
        and _word(ws, i - 3) not in compared  # más el té que el café
    )


_THINK = _words("creo crees cree creemos creen")
_GUSTAR = _words("gusta gustan gustaba gustó gustaría")


FINDERS: dict[str, Finder] = {
    "es.ser": _marker(_SER),
    "es.present": _each(_present),
    "es.usted": _marker(_words("tú usted ustedes")),
    "es.articles": _each(_article),
    "es.possessive": _marker(_POSSESSIVES),
    "es.tener": _each(_have),
    "es.gustar": _then(_words("me te le nos les"), _NONE, lambda w: w in _GUSTAR),
    "es.no": _marker(_words("no")),
    "es.plural": _plural,
    "es.hay": _each(lambda ws, i: ws[i] == "hay" and _word(ws, i + 1) != "que"),
    "es.estar": _then(_ESTAR, _NONE, lambda w: w in _PLACES),
    "es.adjectives": _each(_adjective),
    "es.preterite": _each(_preterite),
    "es.al_del": _each(
        lambda ws, i: ws[i] in ("al", "del") and not _word(ws, i + 1).endswith(_INFINITIVE)
    ),
    "es.progressive": _progressive,
    "es.creo_que": _then(_THINK, _NONE, lambda w: w == "que"),
    "es.personal_a": _personal_a,
    "es.demonstratives": _marker(_DEMONSTRATIVES),
    "es.lo_la": _each(_lo_la),
    "es.hace": _then(
        _words("hace hizo hacía hará"),
        _VERY,
        lambda w: w in _words("frío calor sol viento fresco buen mal"),
    ),
    "es.tener_frio": _then(_TENER, _VERY, lambda w: w in _HAVE_NOUNS),
    "es.reflexive": _reflexive,
    "es.imperative": _each(_command),
    "es.se_puede": _se_puede,
    "es.por_para": _each(
        lambda ws, i: ws[i] in ("por", "para") and _word(ws, i + 1) not in _SET_PHRASES
    ),
    "es.present_perfect": _after_aux(_HABER_PRESENT),
    "es.superlative": _superlative,
    "es.duele": _marker(_words("duele duelen dolía dolían dolió dolieron")),
    "es.relative": _each(_relative),
    "es.estar_feeling": _then(_ESTAR, _VERY, _of(_FEELINGS)),
    "es.porque": _marker(_words("porque")),
    "es.comparative": _comparative,
    "es.imperfect": _each(_imperfect),
    "es.pluperfect": _after_aux(_HABER_IMPERFECT),
    # Disculpe and no fumes are the same form, told to someone.
    "es.present_subjunctive": _each(
        lambda ws, i: _present_subjunctive(ws, i) and not _command(ws, i)
    ),
    "es.future": _each(_future),
    "es.conditional": _each(_conditional),
    "es.si": _marker(_words("si")),
    "es.imperfect_subjunctive": _each(_imperfect_subjunctive),
}
