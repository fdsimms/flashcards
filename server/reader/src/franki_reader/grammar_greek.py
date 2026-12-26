"""Grammar points for Greek beside its tenses and cases, which are in grammar_europe.py
(docs/read-and-listen/architecture.md, Grammar).

Each finder takes a line's words, lowercased (grammar.words), and returns the spans that use the
point: most by their own small words (δεν, ότι, που), and where a word has two jobs (το is "the"
and "it", μου is "my" and "to me") by the words around it, with simplemma saying which words are
verbs. Commas and question marks are lost before a line gets here, so a word that differs only by
them can't be told apart. Accents are kept: πού asks where, and που is "that". Close but not
perfect, as every language's are.

A command and "would" are made of a form another point is named for (κόψε is also "he cut" to
simplemma, θα ήθελα has the imperfect), so the past, the imperfect and θα are found here again
without them.

`FINDERS` is each point's finder by id, for grammar.py to join to the point in grammar_points.json;
this module doesn't import grammar.py, so the two don't import each other.
"""

import re

from franki_reader import grammar_europe
from franki_reader.grammar_europe import (
    _EL_NEW_CLAUSE,
    _EL_PRONOUNS,
    Finder,
    Span,
    _each,
    _el_imperfect,
    _el_nominal,
    _el_past,
    _el_verb,
    _el_verb_word,
    _lemma,
    _marker,
    _words,
)

_EIMAI = _words("είμαι είσαι είναι είμαστε είστε είσαστε")
_WAS = _words("ήμουν ήσουν ήταν ήμασταν ήσασταν")
_NOT = _words("δεν δε μην μη")
# What comes between a particle and its verb: να μη σου το πω.
_CLITICS = _EL_PRONOUNS | _NOT | _words("τη τις με σε")


def _word(ws: list[str], i: int) -> str:
    """The word at `i`, or nothing past either end."""
    return ws[i] if 0 <= i < len(ws) else ""


def _base(word: str) -> str:
    return _lemma(word, "el") if word else ""


def _is_verb(word: str) -> bool:
    return word != "" and _el_verb_word(word)


def _nominal(word: str) -> bool:
    return word != "" and _el_nominal(word, None)


def _verb_after(ws: list[str], i: int) -> int | None:
    """The verb a particle at `i` goes with, past the pronouns between them (να το γράψω)."""
    j = i + 1
    while _word(ws, j) in _CLITICS:
        j += 1
    return j if _is_verb(_word(ws, j)) or _word(ws, j) in _EIMAI else None


def _with_verb(ws: list[str], i: int) -> list[str]:
    """The small words before the verb at `i`, back to the first that isn't one: να μη σου το."""
    a = i
    while a > 0 and ws[a - 1] in _CLITICS | _words("να θα ας"):
        a -= 1
    return ws[a:i]


# ==== Verbs ====

_SINGULAR_YOU = ("εις", "άς", "είς", "σαι")
_POLITE_YOU = ("τε", "στε")
_YOU_IRREGULAR = _words("λες πας τρως θες κλαις ακούς ζεις είσαι έχεις")
_PRESENT = re.compile(
    r"(ω|ώ|εις|ει|ουμε|ετε|ουν|ουνε|άς|άει|ά|άμε|άτε|άνε|άν|είς|εί|ούμε|είτε|ούν|ούνε"
    r"|μαι|σαι|ται|όμαστε|όσαστε|εστε|άστε)$"
)
_GOING = _words("πάω πας πάει πάμε πάτε πάνε")
_PRESENT_IRREGULAR = _GOING | _words(
    "λες λέει λέμε λέτε λένε τρως τρώει τρώμε τρώτε τρώνε",
    "ακούς ακούει ακούμε ακούτε ακούνε κλαις κλαίει κλαίμε κλαίτε κλαίνε θες φταις φταίει",
)
# Verbs with a point of their own.
_OWN_POINT = _words(
    "είμαι έχω μπορώ πρέπει αρέσω υπάρχω πονάω κρυώνω πεινάω διψάω νυστάζω βρέχω χιονίζω"
)
_SAID_TO_BE_POLITE = _words("παρακαλώ ευχαριστώ")


def _present_stem(word: str, lemma: str) -> bool:
    """A form made on the stem of the present: βρέχει, where βρέξει comes only after να or αν."""

    def bare(w: str) -> str:
        return re.sub(r"(άω|ω|ώ|ομαι|άμαι|ούμαι|μαι)$", "", w)

    return grammar_europe._unaccented(word).startswith(grammar_europe._unaccented(bare(lemma)))


_PRESENT_ENDINGS = _words(
    "ω εις ει ουμε ετε ουν ουνε αω ας αει α αμε ατε ανε αν ειτε",
    "ομαι εσαι εται ομαστε οσαστε εστε ονται αμαι ασαι αται ουμαι εισαι ειται ουνται",
)
# Verbs with one form for both: θα κάνω is "I'll do" and "I'll be doing". They choose nothing.
_ONE_FORM = _words("κάνω περιμένω ξέρω έχω είμαι κρίνω αρέσω πρέπει")
# Forms of one action that keep the stem of the present: γίνω is from γίνομαι, and φέρω from φέρνω.
_ONE_ACTION = re.compile(r"^(γίν|φέρ)(ω|εις|ει|ουμε|ετε|ουν|ουνε)$")


def _ongoing(ws: list[str], i: int) -> int:
    """Where θα or να with a verb in the present ends (θα γράφω, να το διαβάζει), or 0: with the stem
    of the simple past (θα γράψω) it is one action, which is only να or θα."""
    if ws[i] not in ("να", "θα"):
        return 0
    j = _verb_after(ws, i)
    if j is None or ws[j] in _EIMAI or _ONE_ACTION.search(ws[j]):
        return 0
    word, lemma = ws[j], _base(ws[j])
    if lemma in _ONE_FORM or word in _GOING or word == "φάω":
        return 0
    # As in `_present`: simplemma lists μιλάω under another verb.
    if word in _PRESENT_IRREGULAR or word.endswith("άω"):
        return j + 1
    stem = re.sub(r"(αω|ω|ομαι|αμαι|ουμαι|μαι)$", "", grammar_europe._unaccented(lemma))
    plain = grammar_europe._unaccented(word)
    return j + 1 if plain.startswith(stem) and plain[len(stem) :] in _PRESENT_ENDINGS else 0


def _present(ws: list[str], i: int) -> bool:
    """A verb in the present that isn't after να, θα or μην, where it would be another point."""
    w = ws[i]
    if not _is_verb(w) or w in _EIMAI | _WAS | _SAID_TO_BE_POLITE:
        return False
    if _base(w) in _OWN_POINT or _weather_at(ws, i) or _in_perfect(ws, i):
        return False
    if set(_with_verb(ws, i)) & _words("να θα ας μην μη"):
        return False
    if w in _PRESENT_IRREGULAR:
        return True
    if _el_past(ws, i) or _command(ws, i):
        return False
    # Simplemma lists μιλάω under another verb. Only φάω is not a present in -άω.
    own = w.endswith("άω") and w != "φάω"
    return own or (bool(_PRESENT.search(w)) and _present_stem(w, _base(w)))


def _in_perfect(ws: list[str], i: int) -> bool:
    """Part of έχω πάει or είχα πάει, from its helper to its verb."""
    found = (grammar_europe.FINDERS[p](ws) for p in ("el.perfect", "el.pluperfect"))
    return any(a <= i < b for spans in found for a, b in spans)


def _you(ws: list[str], i: int) -> bool:
    """A word that is either friendly or polite: εσύ, εσείς, γεια σου, or a verb's "you" ending."""
    w = ws[i]
    if w in _words("εσύ εσείς εσένα εσάς"):
        return True
    if w in ("σου", "σας"):
        return _word(ws, i - 1) == "γεια"
    if w in _YOU_IRREGULAR | _words("είστε είσαστε έχετε"):
        return True
    return (
        _el_verb(w) is not None
        and w.endswith(_SINGULAR_YOU + _POLITE_YOU)
        and not _el_past(ws, i)
        and not w.endswith("μαστε")
    )


_HAVE = _words("έχω έχεις έχει έχουμε έχετε έχουν έχουνε")
_SKY = _words("ήλιο αέρα συννεφιά ομίχλη υγρασία λιακάδα χιόνι κρύο ζέστη δροσιά βροχή")


def _echo(ws: list[str], i: int) -> bool:
    """Having something: not the helper of a perfect (έχω γράψει), or the weather (έχει ήλιο)."""
    return ws[i] in _HAVE and not _in_perfect(ws, i) and not _weather_at(ws, i)


def _weather_at(ws: list[str], i: int) -> bool:
    j = i + 1
    while _word(ws, j) in _words("πολύ πολλή λίγο λίγη και"):
        j += 1
    return ws[i] in ("κάνει", "έχει") and _word(ws, j) in _SKY


def _weather(ws: list[str], i: int) -> bool:
    """Κάνει κρύο, έχει ήλιο, βρέχει. Κάνει with anything else is doing or making it."""
    asked = ws[i] == "κάνει" and _word(ws, i - 1) == "καιρό"
    return asked or _weather_at(ws, i) or ws[i] in _words("βρέχει χιονίζει φυσάει")


_FEEL = _words(
    "κρυώνω κρυώνεις κρυώνει κρυώνουμε κρυώνετε κρυώνουν",
    "ζεσταίνομαι ζεσταίνεσαι ζεσταίνεται ζεσταινόμαστε ζεσταίνεστε ζεσταίνονται",
    "πεινάω πεινάς πεινάει πεινά πεινάμε πεινάτε πεινάνε πεινούν",
    "διψάω διψάς διψάει διψά διψάμε διψάτε διψάνε διψούν",
    "νυστάζω νυστάζεις νυστάζει νυστάζουμε νυστάζετε νυστάζουν",
)


def _reflexive(ws: list[str], i: int) -> bool:
    """A verb in -μαι in the present, whatever person: σηκώνομαι, κοιμάσαι, ντύνεται."""
    return (
        ws[i] not in _EIMAI
        and ws[i].endswith(("μαι", "σαι", "ται", "όμαστε", "όσαστε", "εστε", "άστε"))
        and _is_verb(ws[i])
    )


def _then_verb(first: frozenset[str]) -> Finder:
    """One of `first` with να right after it: μπορώ να, πρέπει να."""
    return lambda ws: [
        (i, i + 2) for i in range(len(ws) - 1) if ws[i] in first and ws[i + 1] == "να"
    ]


def _with_pronoun(verbs: frozenset[str], pronouns: frozenset[str]) -> Finder:
    """A verb that says who by the pronoun before it: μου αρέσει, με πονάει. With a name instead
    (Στον Νίκο αρέσει) it is the verb alone."""
    return lambda ws: [
        (i - 1 if _word(ws, i - 1) in pronouns else i, i + 1)
        for i, w in enumerate(ws)
        if w in verbs
    ]


# ==== Commands ====

_TELL_IRREGULAR = _words(
    "έλα ελάτε πες πείτε πέστε δες δείτε φάε φάτε πιες πιείτε πάρε πάρτε βάλε βάλτε δώσε δώστε",
    "φέρε φέρτε φύγε φύγετε βγες βγείτε μπες μπείτε ανέβα ανεβείτε κατέβα κατεβείτε κάτσε",
    "κάθισε καθίστε πήγαινε πηγαίνετε τρέχα κοίτα κοιτάξτε σταμάτα σταματήστε περίμενε άκου",
    "ακούστε μίλα μιλήστε ξύπνα πρόσεχε προσέξτε γέλα ρώτα ρωτήστε βοήθα κάνε κάντε άσε αφήστε",
    "στείλε στείλτε μείνε μείνετε πλύνε πλύντε σήκω σηκωθείτε",
)
_POLITE_COMMAND = re.compile(r"(ξτε|ψτε|στε|ήστε)$")
_VOWELS = re.compile(r"αι|ει|οι|υι|ου|αυ|ευ|[αεηιουω]")
_THEN = _words("χθες χτες προχθές προχτές πέρσι")


def _tell(word: str) -> str:
    """A command without the accent it gains before a pronoun: άνοιξέ το, περίμενέ με."""
    return word[:-1] + "ε" if word.endswith("έ") and re.search(r"[άέήίόύώ].*έ$", word) else word


def _command(ws: list[str], i: int) -> bool:
    """A command: κόψε, περιμένετε, άνοιξέ το. The past of a short verb has an ε before it that a
    command doesn't (έκοψε, "he cut"), and a longer verb's are the same word, so that one needs to
    open the line, or come beside παρακαλώ."""
    w = _tell(ws[i])
    if _with_verb(ws, i) and set(_with_verb(ws, i)) & _words("να θα ας μην μη δεν δε"):
        return False
    if w in _TELL_IRREGULAR:
        return True
    lemma = _el_verb(w)
    if lemma is None or lemma in ("είμαι", "έχω"):
        return False
    if _POLITE_COMMAND.search(w) and not w.endswith(("εστε", "άστε", "όσαστε", "μαστε")):
        return True
    if not w.endswith("ε") or w.endswith(("με", "τε", "νε", "ηκε", "ούσε")):
        return False
    syllables = len(_VOWELS.findall(grammar_europe._unaccented(w)))
    if syllables == 2:
        return not _el_imperfect(ws, i) and w not in _PAST_SHORT
    opens = i == 0 or "παρακαλώ" in (_word(ws, i - 1), _word(ws, i + 1)) or w != ws[i]
    past = w[0] in "έ" or bool(set(ws) & _THEN)
    return syllables == 3 and opens and not past


# Two syllables, and "he did" all the same: they have no ε to lose.
_PAST_SHORT = _words("είδε είπε είχε ήρθε ήθελε ήξερε ήπιε πήγε πήρε βρήκε βγήκε μπήκε πήγαινε")


def _dont(ws: list[str], i: int) -> int | None:
    """Where a "don't" that starts at word `i` ends: μη φύγεις. After να it is "not to"."""
    if ws[i] not in ("μη", "μην") or _word(ws, i - 1) in _words("να ας"):
        return None
    verb = _verb_after(ws, i)
    if verb is None or not ws[verb].endswith(_SINGULAR_YOU + _POLITE_YOU):
        return verb + 1 if verb is not None and ws[verb] in _YOU_IRREGULAR else None
    return verb + 1


def _imperative(ws: list[str]) -> list[Span]:
    out: list[Span] = []
    for i in range(len(ws)):
        end = _dont(ws, i)
        if end is not None:
            out.append((i, end))
        elif _command(ws, i):
            out.append((i, i + 1))
    return out


# ==== Να and θα ====

_PERSONS: tuple[tuple[str, ...], ...] = (
    ("ω", "ώ", "μαι"),
    ("εις", "είς", "άς", "ας", "σαι", "ες"),
    ("ει", "εί", "άει", "ται"),
    ("με", "μαστε"),
    ("τε", "στε"),
    ("ουν", "ούν", "άνε", "ουνε", "ούνε", "νται"),
)
_WANT = _words("θέλω θες ήθελα θέλεις θέλει θέλουμε θέλετε θέλουν θέλουνε")
_HOPE = _words("ελπίζω ελπίζουμε εύχομαι ευχόμαστε")


def _person(word: str) -> int | None:
    if word in _EIMAI:
        return {"είμαι": 0, "είσαι": 1, "είναι": 2, "είμαστε": 3, "είστε": 4, "είσαστε": 4}[word]
    if word == "ήθελα":
        return 0
    if word in _words("πας λες τρως θες ακούς ζεις δεις πεις πιεις βγεις μπεις"):
        return 1
    if word in _words("πάνε λένε τρώνε ακούνε φάνε"):
        return 5
    # Of the ending that is longest, so -μαστε is "we" and not -τε's "you".
    found = [(len(e), p) for p, ends in enumerate(_PERSONS) for e in ends if word.endswith(e)]
    return max(found)[1] if found else None


def _someone_else(ws: list[str]) -> list[Span]:
    """Wanting someone else to do it (θέλω να έρθεις, not θέλω να έρθω), and hoping."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        if w not in _WANT | _HOPE:
            continue
        # The one who should do it can come between: θέλω ο Νίκος να έρθει.
        to = next((j for j in range(i + 1, min(len(ws), i + 5)) if ws[j] == "να"), None)
        if to is None or any(x in _EL_NEW_CLAUSE for x in ws[i + 1 : to]):
            continue
        verb = _verb_after(ws, to)
        if verb is None or (w in _WANT and _person(ws[verb]) in (_person(w), None)):
            continue
        out.append((i if to == i + 1 else to, verb + 1))
    return out


def _would(ws: list[str], i: int) -> int | None:
    """Where the "would" that starts with θα at word `i` ends: θα ήθελα, θα το έπαιρνα."""
    if ws[i] != "θα":
        return None
    j = i + 1
    while _word(ws, j) in _CLITICS:
        j += 1
    past = j < len(ws) and (_el_past(ws, j) or ws[j] in _words("έπρεπε ήθελα"))
    return j + 1 if past else None


def _without(point: str) -> Finder:
    """A point grammar_europe.py finds, less the words that are part of a "would" or a command."""

    def find(ws: list[str]) -> list[Span]:
        would = {j for i in range(len(ws)) for j in range(i, _would(ws, i) or i)}
        return [
            (a, b)
            for a, b in grammar_europe.FINDERS[point](ws)
            if a not in would and not (point == "el.past" and _command(ws, a))
        ]

    return find


# ==== Nouns and what goes with them ====


def _article(ws: list[str], i: int) -> bool:
    """The or a before its noun. Τον and την show a case, which is another point."""
    after = _word(ws, i + 1)
    return ws[i] in _words("ο η το οι τα ένας μια μία ένα") and _nominal(after) and after != "πιο"


# What is done "to me", so a μου before it goes with the verb and not with the noun before it.
_TO_ME = _words(
    "αρέσω λείπω φαίνομαι πονάω δίνω λέω στέλνω φέρνω δείχνω γράφω εξηγώ ζητάω τηλεφωνώ απαντάω"
)


def _possessive(ws: list[str], i: int) -> bool:
    """A noun's μου, σου or του: ο αδελφός μου. Before a verb it is "to me" (μου έδωσε), and του
    or της before another noun is "of the"."""
    w, before, after = ws[i], _word(ws, i - 1), _word(ws, i + 1)
    if _base(w) == "δικός":
        return True
    if w not in _words("μου σου του της μας σας τους") or not _nominal(before):
        return False
    if _base(after) in _TO_ME or _base(before) == "δικός":
        return False
    if before in _words("γεια μαζί πιο μπροστά δίπλα κοντά κάτι τίποτα ευχαριστώ"):
        return False
    return w in _words("μου σου μας σας") or not _nominal(after)


_NUMBERS = _words(
    "δύο δυο τρεις τρία τέσσερις τέσσερα πέντε έξι εφτά επτά οκτώ οχτώ εννιά εννέα δέκα έντεκα",
    "δώδεκα είκοσι τριάντα σαράντα πενήντα εκατό",
)
_SEVERAL = _words(
    "οι τα τις στους στις στα πολλοί πολλές πολλά λίγοι λίγες λίγα μερικοί μερικές μερικά",
    "κάποιοι κάποιες κάποια",
)
_MEASURES = _words("ευρώ")  # δύο ευρώ: as for one


def _plural(ws: list[str]) -> list[Span]:
    """More than one of a noun, after a number or a word that goes before several."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        several = w in _SEVERAL or (w == "τους" and _word(ws, i + 1).endswith(("ους", "ούς")))
        if not several and w not in _NUMBERS:
            continue
        end = i + 1
        while end <= i + 2 and _nominal(_word(ws, end)) and ws[end] not in _NUMBERS | _MEASURES:
            end += 1
        if end > i + 1:
            out.append((i, end))
    return out


_WHEN = _words(
    "λίγο ώρα ώρες λεπτά λεπτό μέρες εβδομάδες μήνες χρόνια δευτέρα τρίτη τετάρτη πέμπτη",
    "παρασκευή σάββατο κυριακή αρχή τέλος",
)


def _place(ws: list[str], i: int) -> bool:
    """Σε, alone or with its "the": στην κουζίνα. Στις οκτώ is when, and σε βλέπω is "you"."""
    after = _word(ws, i + 1)
    if ws[i] == "σε":
        named = _nominal(after) or after in _words("ένα έναν μια μία αυτό αυτή αυτόν")
        return named and after not in _WHEN | _NUMBERS
    at = ws[i] in _words("στον στην στη στο στους στις στα")
    return at and after not in _WHEN | _NUMBERS and _nominal(after)


_QUALITIES = _words(
    "καινούργιος νέος παλιός μεγάλος μικρός καλός κακός ωραίος όμορφος άσχημος ακριβός ακριβής φτηνός",
    "φθηνός κόκκινος μπλε πράσινος κίτρινος μαύρος άσπρος λευκός γκρι γκρίζος ψηλός",
    "κοντός μακρύς ζεστός κρύος δροσερός γρήγορος αργός ενδιαφέρων βαρετός δύσκολος εύκολος",
    "βαρύς ελαφρύς νόστιμος καυτερός γλυκός ξινός φρέσκος καθαρός βρόμικος βρώμικος δυνατός",
    "αδύναμος διάσημος ευγενικός αστείος ήσυχος λεπτός χοντρός γεμάτος άδειος ανοιχτός κλειστός",
    "κουρασμένος χαρούμενος λυπημένος θυμωμένος άρρωστος έξυπνος τέλειος υπέροχος φοβερός",
)
_IS = _EIMAI | _WAS
_VERY = _words("πολύ τόσο υπερβολικά λίγο και πάντα αρκετά πραγματικά")
_MORE_ENDING = re.compile(r"(ότερ|ύτερ|ερότερ)(ος|η|ο|οι|ες|α|ου|ης|ους|ων|ον)$")
_MOST_ENDING = re.compile(r"ότατ(ος|η|ο|οι|ες|α)$")
_THE = _words("ο η το οι τα του της τον την τη τους τις των στον στην στη στο στους στις στα")


def _more(word: str) -> bool:
    """A describing word with "more" in its ending: μεγαλύτερος. Δεύτερος is "second"."""
    plain = grammar_europe._unaccented(word)
    not_more = _base(word) == "δεύτερος" or plain in ("αργοτερα", "νωριτερα")
    return not not_more and bool(_MORE_ENDING.search(word))


def _adjective(ws: list[str], i: int) -> bool:
    """A common describing word before its noun or after είναι. Είμαι καλά is "I'm well"."""
    w = ws[i]
    if _base(w) not in _QUALITIES or w in ("καλά", "λεπτά", "λεπτό") or _more(w):
        return False
    if _word(ws, i - 1) == "πιο" or _MOST_ENDING.search(w):
        return False
    said = i - 1
    while _word(ws, said) in _VERY:
        said -= 1
    if w == "κρύο" and _weather_at(ws, said):
        return False
    return _word(ws, said) in _IS or (_nominal(_word(ws, i + 1)) and _word(ws, i + 1) != "πιο")


def _of_all(ws: list[str]) -> list[Span]:
    """The most: το πιο ήσυχο, ο καλύτερος, ωραιότατο, and πιο πολύ with a verb and nothing to
    compare it with."""
    out: list[Span] = []
    for i, w in enumerate(ws):
        the = _word(ws, i - 1) in _THE
        most = w == "πιο" and _word(ws, i + 1) == "πολύ" and not {"από", "απ"} & set(ws[i:])
        if w == "πιο" and the:
            out.append((i - 1, i + 1))
        elif w == "πιο" and most and {"αρέσει", "αρέσουν"} & set(ws):
            out.append((i, i + 2))
        elif _more(w) and the:
            out.append((i - 1, i + 1))
        elif _MOST_ENDING.search(w):
            out.append((i, i + 1))
    return out


def _comparative(ws: list[str], i: int) -> bool:
    """More than: πιο ψηλός, μεγαλύτερος. With "the" before it, it is the most."""
    if (ws[i] != "πιο" and not _more(ws[i])) or _word(ws, i - 1) in _THE:
        return False
    return not any(a <= i < b for a, b in _of_all(ws))


_THIS = _words("αυτός αυτή αυτό αυτοί αυτές αυτά αυτόν αυτήν αυτούς αυτού αυτής αυτών")


def _pointing(ws: list[str], i: int) -> bool:
    """This and that: αυτό το βιβλίο, εκείνη. Αυτός alone, with no noun, is "he"."""
    if _base(ws[i]) == "εκείνος" and ws[i] != "εκεί":
        return True
    this = ws[i] in _THIS and _word(ws, i + 1) in _THE and _nominal(_word(ws, i + 2))
    return this or ws[i] in ("αυτό", "αυτά")


_IT = _words("τον την τη το τους τις τα")


def _it(ws: list[str], i: int) -> bool:
    """Him, her, it or them before the verb (το παίρνω), or after a command (άνοιξέ το)."""
    if ws[i] not in _IT:
        return False
    after = _word(ws, i + 1)
    if _is_verb(after) or after in _EIMAI:
        return True
    return i > 0 and _command(ws, i - 1) and not _nominal(after)


_ADDRESSED = _words("γεια ευχαριστώ καλημέρα καλησπέρα καληνύχτα συγγνώμη έλα αντίο")


def _called(ws: list[str], i: int) -> bool:
    """Someone spoken to: φίλε, γιατρέ, and after a greeting a man's name without its -ς (γεια σου
    Νίκο). A name that has the same form everywhere (Μαρία) can't be told from any other use."""
    w, lemma = ws[i], _base(ws[i])
    if w.endswith(("ε", "έ")) and lemma.endswith(("ος", "ός")) and lemma[:-2] == w[:-1]:
        return True
    greeted = _word(ws, i - 1) in _ADDRESSED or (
        _word(ws, i - 1) in ("σου", "σας") and _word(ws, i - 2) == "γεια"
    )
    return greeted and lemma == w + "ς"


def _relative(ws: list[str], i: int) -> bool:
    """Που after what it says more about: το σκυλί που μου αρέσει. After a feeling it is "that"
    (χαίρομαι που ήρθες), and τώρα που is "now that"."""
    before = _word(ws, i - 1)
    known = _nominal(before) or before in _EL_PRONOUNS | _words("ένα ένας μία")
    aside = _words("τώρα έτσι κρίμα πριν μόλις αφού ακόμα όπως")
    return ws[i] == "που" and known and before not in aside


FINDERS: dict[str, Finder] = {
    "el.eimai": _marker(_EIMAI),
    "el.present": _each(_present),
    "el.esis": _each(_you),
    "el.articles": _each(_article),
    "el.possessive": _each(_possessive),
    "el.echo": _each(_echo),
    "el.mou_aresei": _with_pronoun(
        _words("αρέσει αρέσουν αρέσουνε"), _words("μου σου του της μας σας τους μ μ' σ σ'")
    ),
    "el.den": _marker(_words("δεν δε")),
    "el.plural": _plural,
    "el.yparchei": _marker(_words("υπάρχει υπάρχουν υπάρχουνε")),
    "el.se": _each(_place),
    "el.adjectives": _each(_adjective),
    "el.boro_na": _then_verb(_words("μπορώ μπορείς μπορεί μπορούμε μπορείτε μπορούν μπορούνε")),
    "el.prepei_na": _then_verb(_words("πρέπει")),
    "el.oti": _marker(_words("ότι πως")),
    "el.vocative": _each(_called),
    "el.demonstratives": _each(_pointing),
    "el.object_pronouns": _each(_it),
    "el.kanei": _each(_weather),
    "el.kryono": _marker(_FEEL),
    "el.reflexive": _each(_reflexive),
    "el.imperative": _imperative,
    "el.superlative": _of_all,
    "el.ponaei": _with_pronoun(
        _words("πονάει πονάνε πονούν πονάν"), _words("με σε τον την τη μας σας τους τις το")
    ),
    "el.aspect": lambda ws: [(i, end) for i in range(len(ws)) if (end := _ongoing(ws, i))],
    "el.pou": _each(_relative),
    "el.giati": _marker(_words("γιατί επειδή")),
    "el.comparative": _each(_comparative),
    "el.allos_na": _someone_else,
    "el.tha_imperfect": lambda ws: [(i, end) for i in range(len(ws)) if (end := _would(ws, i))],
    "el.an": _each(lambda ws, i: ws[i] in ("αν", "εάν") and _word(ws, i + 1) != "και"),
    # Found in grammar_europe.py, less a command (κόψε) and "would" (θα ήθελα).
    "el.past": _without("el.past"),
    "el.imperfect": _without("el.imperfect"),
    "el.tha": _without("el.tha"),
}
