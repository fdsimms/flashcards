"""Grammar points for Norwegian beside its tenses and passive, which are in grammar_europe.py
(docs/read-and-listen/architecture.md, Grammar).

Each finder takes a line's words, lowercased (grammar.words), and returns the spans that use the
point: most by their own small words (ikke, fordi, for å), and where a word has two jobs (det is
"it", "that" and "the"; -er is a present and a plural) by the words around it. simplemma has no
parts of speech, so a word is a verb when its present participle is a word too (snakkende), and
one that may be either (kaker, "cakes" or "bakes") is taken by the subject beside it. Commas are
lost before a line gets here. Close but not perfect, as every language's are.

`FINDERS` is each point's finder by id, for grammar.py to join to the point in grammar_points.json;
this module doesn't import grammar.py, so the two don't import each other.
"""

from franki_reader.grammar_europe import (
    _NB_NEUTER_E,
    _NB_SUBJECTS,
    Finder,
    Span,
    _each,
    _known,
    _lemma,
    _marker,
    _nb_participle,
    _nb_past,
    _words,
)

# Subjects that can't be a verb's object as well: "ser jeg" is always inverted, "ser det" often isn't.
_CLEAR_SUBJECTS = _words("jeg du han hun vi de man")
_QUESTION = _words("hva hvem hvor når hvordan hvorfor hvilken hvilket hvilke")
# Said before a sentence without being its first part, so the verb after them isn't second.
_OPENERS = _words("hei ja nei jo og men eller unnskyld takk beklager")
_MODALS = _words("kan vil må skal bør kunne ville måtte skulle burde")
_ARTICLES = _words("en ei et")
_THE = _words("den det de")
_THIS = _words("denne dette disse")
_MINE = _words("min mi mitt mine din di ditt dine vårt våre sin sitt sine")
_NUMBERS = _words("to tre fire fem seks sju syv åtte ni ti elleve tolv tjue hundre mange noen")
_PREPOSITIONS = _words("på etter med for til av om fra i uten ved mot under over")
# Verbs whose present is no infinitive with -r.
_PRESENT_IRREGULAR = _words("gjør vet spør sier er har tar blir")
_IT_VERBS = _words("er var blir ble regner regnet snør snødde blåser finnes")
# Words that look like a noun with its ending, or like a plural.
_NO_NOUN = _words(
    "sulten åpen egen liten voksen noen annen ingen siden alene hele annet eget noe nesten",
    "ikke bra ta la fra da ja hva både ofte lite meget veldig litt over etter under eller hver her",
    "der når for før mer flere dere henne hennes være gang eldre større bedre mindre yngre verre senere tidligere",
)
_ADJECTIVES = _words(
    "ny stor liten gammel ung fin pen god dårlig høy lav lang kort dyr billig rød blå grønn gul",
    "hvit svart brun grå kald varm viktig vanskelig lett vakker stygg norsk engelsk hyggelig snill",
    "morsom kjedelig interessant sterk ren skitten rask sakte deilig sint glad trist lys mørk kjent",
    "ledig riktig hel halv stille tung tynn tykk bred smal søt sunn rik fattig nær fri klar åpen",
)
_COMPARED = _words("eldre yngre større mindre bedre verre lengre tyngre færre flere")
_TOPMOST = _words(
    "eldst eldste yngst yngste størst største minst minste best beste verst verste lengst lengste",
    "tyngst tyngste flest fleste mest meste nærmest nærmeste høyest høyeste",
)
_REFLEXIVE_VERBS = _words(
    "legge kle vaske barbere sette skynde føle glede bekymre kjede kose gifte bestemme forsove",
    "konsentrere sminke stelle tørke reise bevege forestille lure snu oppføre hvile utvikle ha",
)
_OWN = {"meg": "jeg", "deg": "du", "oss": "vi"}
_TIME_AFTER_I = _words(
    "dag går morgen morges år natt kveld fjor sommer høst vinter vår ettermiddag formiddag helgen",
    "helga uka uken stedet tillegg orden",
)
_NOT_A_PLACE_AFTER_PAA = _words(
    "mandag tirsdag onsdag torsdag fredag lørdag søndag meg deg seg oss dem ham henne norsk engelsk",
    "nytt tide grunn ski det den hva at å",
)
_VERBS_WITH_PAA = _words("vente se høre tenke lure passe slå skru kle stole ligne prøve ta tro gå")
_NOT_PURPOSE = _words("redd stedet takk glad kjent lei ansvar bekymret flink")
# Said to someone as they stand. Many a verb's command is a noun too (takk, regn, fisk), so the rest
# are only commands before a word that shows it.
_COMMANDS = _words(
    "kom vent gå kjør sving ta se gi hold les skriv spis drikk ring hjelp si snakk åpne lukk bruk",
    "husk glem prøv sitt sett legg stå bli hør lytt velg spør svar betal kjøp start slutt vask stopp",
    "rydd tegn besøk finn følg pass kok stek smak bland fortell forklar gjenta slapp skynd vær gjør",
    "la dra løp syng sov bestill gjett",
)
_WEATHER = _words("kaldt varmt sol overskyet glatt tåke tåkete vind surt mildt lyst mørkt skyet")
_PLACE_WORDS = _words("her der i på under over ved bak foran nær hjemme ute inne igjen")


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


def _is_verb(infinitive: str) -> bool:
    """A verb, by its present participle: snakke has snakkende, jakke has no jakkende."""
    return infinitive[-1:] in tuple("eaiouyæøå") and any(
        _known(stem + "ende", "nb") for stem in (infinitive.removesuffix("e"), infinitive)
    )


def _is_noun(word: str) -> bool:
    """Something with an ending for "the" (kaken, huset, øya)."""
    return any(_known(word.removesuffix("e") + end, "nb") for end in ("en", "et", "a"))


def _present(ws: list[str], i: int) -> bool:
    """A verb in the present. A word that is a plural too (kaker, timer) needs its subject beside
    it: jeg baker, hunden sover, der bor broren min."""
    w, before = ws[i], _word(ws, i - 1)
    if w in _PRESENT_IRREGULAR:
        return True
    if len(w) < 3 or not w.endswith("r") or not _is_verb(w[:-1]) or w in _NO_NOUN | {"var"}:
        return False
    if before in _ARTICLES | _NUMBERS or (w == "lærer" and before == "som"):
        return False
    if not _is_noun(w[:-1]):
        return True
    beside = {before, _word(ws, i + 1)}
    if before in _words("ikke også ofte alltid aldri"):
        beside.add(_word(ws, i - 2))
    named = _definite(ws, i - 1) or _definite(ws, i + 1) or before in ("menn", "folk", "barn")
    return named or bool(beside & (_NB_SUBJECTS | _MINE | {"som"}))


def _finite(ws: list[str], i: int) -> bool:
    return 0 <= i < len(ws) and (ws[i] in _MODALS or _present(ws, i) or _nb_past(ws, i))


def _adjective(word: str) -> bool:
    return word != "" and (word in _ADJECTIVES or _lemma(word, "nb") in _ADJECTIVES)


def _definite(ws: list[str], i: int) -> bool:
    """A noun with its ending for "the": hunden, boka, huset, barna, bilene. Not kommet or snakket."""
    w = _word(ws, i)
    lem = _lemma(w, "nb") if w else ""
    if (
        lem == w
        or w in _NO_NOUN | _MINE | _PRESENT_IRREGULAR
        or not w.endswith(("en", "et", "a", "ene", "ne"))
    ):
        return False
    if lem in _ADJECTIVES or w in _TOPMOST:
        return False
    if _nb_participle(w):
        # Bildet and eplet are built as snakket is, so a verb's word needs nothing before it that
        # would make it one.
        near = {_word(ws, i - 1), _word(ws, i - 2)}
        return lem in _NB_NEUTER_E and not near & (_NB_SUBJECTS - _THE | _words("har hadde"))
    return not _nb_past(ws, i) and _is_noun(lem)


def _vaere(ws: list[str], i: int) -> bool:
    return ws[i] == "er"


def _present_point(ws: list[str], i: int) -> bool:
    if ws[i] == "er" or (
        ws[i] in ("har", "blir") and any(_nb_participle(w) for w in ws[i + 1 : i + 4])
    ):
        return False
    return _present(ws, i)


def _starts(ws: list[str], i: int) -> bool:
    """Whether word `i` opens a sentence: the line's first word, or after hei, ja, men."""
    return i == 0 or all(w in _OPENERS for w in ws[:i])


def _questions(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        if _starts(ws, i) and _finite(ws, i) and i + 1 < len(ws):
            if w not in _COMMANDS or ws[i + 1] in _NB_SUBJECTS:  # kom hit
                out.append((i, i + 2))
        elif w in _QUESTION and _starts(ws, i):
            # Hvor mye koster osten: the verb is close behind. Når jeg kommer is "when", with its
            # subject first.
            for j in range(i + 1, min(i + 5, len(ws))):
                if ws[j] in _CLEAR_SUBJECTS:
                    break
                if _finite(ws, j):
                    out.append((i, j + 1))
                    break
    return out


def _word_order(ws: list[str]) -> list[Span]:
    """A verb and then its subject, after something else: nå leser jeg."""
    out: list[Span] = []
    asked = next((w for w in ws if w not in _OPENERS), "") in _QUESTION - {"når"}
    for i in range(1, len(ws) - 1):
        subject = ws[i + 1]
        if not (subject in _CLEAR_SUBJECTS or (subject == "det" and ws[i] in _IT_VERBS)):
            continue
        # Jeg tror du kommer: the verb has its subject before it. Kan du is a question.
        before = _word(ws, i - 1)
        if before in _CLEAR_SUBJECTS | _QUESTION | {"som", "at"} or _starts(ws, i) or asked:
            continue
        if _finite(ws, i) and ws[i : i + 3] != ["er", "du", "snill"]:
            out.append((i, i + 2))
    return out


def _articles(ws: list[str], i: int) -> bool:
    after = _word(ws, i + 1)
    if ws[i] not in _ARTICLES or not after or after in _words("av og eller til gang"):
        return False
    return not _finite(ws, i + 1) and _word(ws, i - 1) not in _THE


def _possessive(ws: list[str], i: int) -> bool:
    if ws[i] in _MINE:
        return True
    # Vår is spring too (i vår, en vår), and hans is a name.
    return ws[i] in _words("vår hans hennes deres") and _definite(ws, i - 1)


def _like(ws: list[str], i: int) -> bool:
    if ws[i] == "like":  # like stor is "as big"
        return _word(ws, i - 1) in _MODALS | {"å"}
    return ws[i] in _words("liker likte likt")


def _plural(ws: list[str], i: int) -> bool:
    w = ws[i]
    lem = _lemma(w, "nb")
    if w in _NO_NOUN | _COMPARED or _present(ws, i) or _nb_past(ws, i) or lem in _ADJECTIVES:
        return False
    if lem == w:
        # To egg: a short neuter noun is the same for more than one, so the number shows it.
        return _word(ws, i - 1) in _NUMBERS and w not in _NUMBERS and _is_noun(w)
    if w == "menn":
        return True
    return w.endswith(("er", "ere", "dre", "tre", "r")) and _is_noun(lem)


def _there_is(ws: list[str]) -> list[Span]:
    """Det er en butikk her. Det er en butikk alone is as often "it's a shop"."""
    out: list[Span] = []
    for i in range(len(ws) - 1):
        two = {ws[i], ws[i + 1]}
        if two == {"det", "finnes"} or two == {"det", "fins"}:
            out.append((i, i + 2))
        elif two in ({"det", "er"}, {"det", "var"}):
            rest = ws[i + 2 :]
            if rest[:1] == ["ikke"]:
                rest = rest[1:]
                if rest[:1] and rest[0] in _words("noe noen"):
                    out.append((i, i + 2))
                    continue
            if not rest:
                continue
            counted = rest[0] in _words("ingen mange noen noe to tre fire fem seks sju åtte ni ti")
            placed = rest[0] in _ARTICLES and bool(set(rest[2:]) & _PLACE_WORDS)
            if counted or placed:
                out.append((i, i + 2))
    return out


def _i_paa(ws: list[str], i: int) -> bool:
    w, after = ws[i], _word(ws, i + 1)
    if not after or _word(ws, i - 1) == "vondt":
        return False
    if w == "i":
        return after not in _TIME_AFTER_I
    if w == "på":
        before = {_lemma(b, "nb") for b in ws[max(0, i - 2) : i]}
        return after not in _NOT_A_PLACE_AFTER_PAA and not before & _VERBS_WITH_PAA
    return w == "under"


def _adjective_point(ws: list[str], i: int) -> bool:
    """A describing word with its noun after a, a number or nothing (en ny bil, nye sko), or after er
    with an ending on it (huset er nytt). After den it is another point's."""
    w = ws[i]
    if not _adjective(w) or w in _COMPARED | _TOPMOST or w.endswith(("ere", "este")):
        return False
    before, after = _word(ws, i - 1), _word(ws, i + 1)
    if before in _THE | _THIS:
        return False
    if before in _words("er var") and _word(ws, i - 2) != "det":
        return w != _lemma(w, "nb")
    if after in _PREPOSITIONS or len(after) < 2 or _finite(ws, i + 1):
        return False
    return _is_noun(_lemma(after, "nb"))


def _imperative(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        said = ws[i - 1] if i else ""
        opens = _starts(ws, i) or (said == "ikke" and _starts(ws, i - 1))
        joined = said == "og" and bool(out)  # gå rett fram og sving til høyre
        if w in _COMMANDS and (opens or joined):
            # Hjelp and svar are nouns too: "svar på norsk" is a command, "svaret" never gets here.
            out.append((i - 1 if said == "ikke" else i, i + 1))
        elif (
            ws[i + 1 : i + 4] == ["er", "du", "snill"]
            and i == 0
            and _known(w.rstrip("e") + "e", "nb")
        ):
            out.append((i, i + 1))
    return out


def _infinitive(ws: list[str]) -> list[Span]:
    """Å and its verb. For å, pleier å and kommer til å are points of their own."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w != "å" or i + 1 >= len(ws) or ws[i + 1][-1:] not in tuple("aeiouyæøå"):
            continue
        near = ws[max(0, i - 4) : i]
        if near[-1:] == ["til"] and "kommer" in near or _purpose(ws, i) is not None:
            continue
        if not set(near) & _words("pleier pleide"):
            out.append((i, i + 2))
    return out


def _purpose(ws: list[str], i: int) -> int | None:
    """Where "for å" starts when the å at `i` is part of it: jeg sparer for å reise. Not redd for å."""
    start = (
        i - 1
        if _word(ws, i - 1) == "for"
        else i - 2
        if ws[max(0, i - 2) : i] == ["for", "ikke"]
        else None
    )
    if start is None or start < 0 or _word(ws, start - 1) in _NOT_PURPOSE:
        return None
    return start


def _for_aa(ws: list[str]) -> list[Span]:
    return [
        (start, i + 1)
        for i, w in enumerate(ws)
        if w == "å" and (start := _purpose(ws, i)) is not None
    ]


def _wants_that(ws: list[str], i: int) -> bool:
    return ws[i] == "at" and bool(set(ws[max(0, i - 3) : i]) & _words("vil ville ønsker"))


def _at(ws: list[str], i: int) -> bool:
    return ws[i] == "at" and not _wants_that(ws, i)


def _vil_at(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i in range(len(ws)):
        if _wants_that(ws, i):
            start = max(j for j in range(max(0, i - 3), i) if ws[j] in _words("vil ville ønsker"))
            out.append((start, i + 1))
    return out


def _reflexive(ws: list[str], i: int) -> bool:
    """Seg, or meg with jeg before it and a verb that is done to oneself: jeg legger meg."""
    if ws[i] == "seg":
        return True
    own = _OWN.get(ws[i])
    near = ws[max(0, i - 4) : i]
    if own is None:
        return False
    verbs = {_lemma(w, "nb") for w in near} | {w.removesuffix("r") for w in near}
    # Du is dropped from a command: legg deg, skynd deg.
    told = ws[i] == "deg" and _starts(ws, i - 1)
    command = {w + "e" for w in near} | {w[:-1] + "e" for w in near if w in ("sett", "legg")}
    if told and ({w + "e" for w in near[-1:]} | command) & _REFLEXIVE_VERBS:
        return True
    worn = "på" in near and bool(verbs & {"ha", "har"})
    return own in near and bool(worn or verbs & (_REFLEXIVE_VERBS - {"ha"}))


def _object_pronoun(ws: list[str], i: int) -> bool:
    return ws[i] in _words("meg deg ham henne oss dem") and not _reflexive(ws, i)


def _demonstrative(ws: list[str], i: int) -> bool:
    if ws[i] in _THIS:
        return not _adjective(_word(ws, i + 1))
    return ws[i] in _THE and _definite(ws, i + 1)


def _double_definite(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i in range(len(ws) - 2):
        if ws[i] not in _THE | _THIS:
            continue
        said = ws[i + 1]
        described = said.endswith(("e", "a", "å")) and (_adjective(said) or said in _TOPMOST)
        described = described or said in _words("første andre siste neste") or said.endswith("ste")
        if described and _definite(ws, i + 2):
            out.append((i, i + 3))
    return out


def _den_det(ws: list[str], i: int) -> bool:
    """It: den with no noun after it, or det after a verb or a small word (jeg tar det). Not the det
    of det er, nor the subject of a question (hva koster det)."""
    w, before, after = ws[i], _word(ws, i - 1), _word(ws, i + 1)
    if w not in ("den", "det") or _definite(ws, i + 1):
        return False
    if after and (_adjective(after) or after in _TOPMOST) and i + 2 < len(ws):
        return False
    if w == "den":
        return True
    if before in _IT_VERBS or after in _IT_VERBS or ws[0] in _QUESTION:
        return False
    if before in _PREPOSITIONS:
        return True
    subject_said = i >= 2 or before not in _NB_SUBJECTS
    follows = _finite(ws, i - 1) or before in _CLEAR_SUBJECTS or _is_verb(before)
    return subject_said and follows and not _starts(ws, i - 1) and not _finite(ws, i + 1)


def _weather(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i in range(len(ws) - 1):
        two = {ws[i], ws[i + 1]}
        if "det" in two and two & _words("regner regnet snør snødde blåser blåste"):
            out.append((i, i + 2))
        elif two in ({"det", "er"}, {"det", "var"}, {"det", "blir"}, {"det", "ble"}):
            for j in range(i + 2, min(i + 5, len(ws))):
                if ws[j] in _WEATHER or (
                    _adjective(ws[j]) and _word(ws, j + 1) in ("", "her", "å", "i")
                ):
                    out.append((i, j + 1))
                    break
                if ws[j] not in _words("ikke så veldig litt for også fortsatt ganske"):
                    break
    return out


def _pleier(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w in ("pleier", "pleide") and "å" in ws[i + 1 : i + 5]:
            out.append((i, i + 1))
    return out


def _superlative(ws: list[str], i: int) -> bool:
    """Størst, den fineste. Not fest, neste or siste, which only end like one."""
    w = ws[i]
    if w in _TOPMOST:
        return True
    return w.endswith(("est", "este")) and _lemma(w, "nb") != w and _adjective(w)


def _comparative(ws: list[str], i: int) -> bool:
    """Eldre, høyere, mer interessant. Not lærere or dere, which only end like one."""
    w = ws[i]
    if w == "enn":
        return True
    if w == "mer":
        return _adjective(_word(ws, i + 1)) or _word(ws, i + 1) == "enn"
    return w in _COMPARED or (w.endswith("ere") and _adjective(w))


def _hurts(ws: list[str], i: int) -> bool:
    """Har vondt, gjør vondt. Det smaker vondt is "it tastes bad"."""
    return ws[i] == "vondt" and bool(
        set(ws[max(0, i - 4) : i]) & _words("har hadde gjør gjorde får fikk")
    )


def _som(ws: list[str], i: int) -> bool:
    """Som before a subject or a verb: boken som jeg leser. Not "as" (som lærer, like stor som)."""
    after = _word(ws, i + 1)
    if ws[i] != "som" or not after or after in _words("om regel vanlig sagt"):
        return False
    if set(ws[max(0, i - 3) : i]) & _words("like så samme akkurat slik"):
        return False
    if after in _NB_SUBJECTS or _finite(ws, i + 1):
        return True
    return after in _words("ikke aldri alltid også ofte") or _definite(ws, i + 1)


def _da(ws: list[str], i: int) -> bool:
    """Da and then who did it: da jeg sov. Da gikk vi is "then", and ja da only a longer yes."""
    after = _word(ws, i + 1)
    if ws[i] != "da" or not after or _word(ws, i - 1) in _words("ja nei jo") or _finite(ws, i + 1):
        return False
    return after in _NB_SUBJECTS or _definite(ws, i + 1)


def _ville(ws: list[str], i: int) -> bool:
    """Would: with hvis, or before ha or a participle. Jeg ville reise is "I wanted to", ville dyr is
    "wild animals"."""
    if ws[i] == "skulle":
        return _word(ws, i + 1) == "gjerne" or _word(ws, i + 2) == "gjerne"
    if ws[i] != "ville" or i == 0:
        return False
    said = ws[i + 1 : i + 4]
    return "hvis" in ws or "gjerne" in said or any(w == "ha" or _nb_participle(w) for w in said)


FINDERS: dict[str, Finder] = {
    "nb.vaere": _each(_vaere),
    "nb.present": _each(_present_point),
    "nb.questions": _questions,
    "nb.articles": _each(_articles),
    "nb.definite": _each(_definite),
    "nb.possessive": _each(_possessive),
    "nb.like": _each(_like),
    "nb.ikke": _marker(_words("ikke")),
    "nb.plural": _each(_plural),
    "nb.det_er": _there_is,
    "nb.i_paa": _each(_i_paa),
    "nb.adjectives": _each(_adjective_point),
    "nb.word_order": _word_order,
    "nb.imperative": _imperative,
    "nb.infinitive": _infinitive,
    "nb.at": _each(_at),
    "nb.object_pronouns": _each(_object_pronoun),
    "nb.demonstratives": _each(_demonstrative),
    "nb.double_definite": _double_definite,
    "nb.den_det": _each(_den_det),
    "nb.det_regner": _weather,
    "nb.reflexive": _each(_reflexive),
    "nb.pleier": _pleier,
    "nb.man": _marker(_words("man")),
    "nb.for_aa": _for_aa,
    "nb.superlative": _each(_superlative),
    "nb.vondt": _each(_hurts),
    "nb.som": _each(_som),
    "nb.fordi": _marker(_words("fordi")),
    "nb.comparative": _each(_comparative),
    "nb.da": _each(_da),
    "nb.vil_at": _vil_at,
    "nb.hvis": _marker(_words("hvis")),
    "nb.ville": _each(_ville),
}
