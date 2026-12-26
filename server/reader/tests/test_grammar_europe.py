"""Grammar points for German, French, Russian, Greek, Polish and Norwegian: each is found in a
sentence that uses it, and left alone in look-alikes."""

from typing import Any

import pytest
from test_grammar_morph import CASE_AND_ASPECT

from franki_reader.grammar import POINTS, points_for, words
from franki_reader.languages import LANGUAGES, Code
from franki_reader.lexicon import lexicon_from


def found(text: str, language: Code) -> dict[str, list[str]]:
    lexicon = lexicon_from([], language)
    ws = words(text, lexicon)
    out = {}
    for p in points_for(language):
        if spans := p.find(ws):
            out[p.id] = [" ".join(ws[a:b]) for a, b in spans]
    return out


CASES: list[tuple[Code, str, str, list[str]]] = [
    # German
    (
        "de",
        "Ich habe ihn gestern gesehen, und sie ist gegangen.",
        "de.perfect",
        ["gesehen", "gegangen"],
    ),
    ("de", "Er hat angerufen.", "de.perfect", ["angerufen"]),
    (
        "de",
        "Ich war müde und ging nach Hause; wir machten Pause.",
        "de.past",
        ["war", "ging", "machten"],
    ),
    ("de", "Sie hatte schon gegessen.", "de.pluperfect", ["gegessen"]),
    ("de", "Ich werde morgen gehen. Es wird regnen.", "de.future", ["werde", "wird"]),
    ("de", "Ich würde kommen, wenn ich Zeit hätte.", "de.subjunctive", ["würde", "hätte"]),
    (
        "de",
        "Das Haus wird gebaut. Er wurde gefragt.",
        "de.passive",
        ["gebaut", "gefragt"],
    ),
    ("de", "Ich kann schwimmen, aber ich muss arbeiten.", "de.modals", ["kann", "muss"]),
    ("de", "Ich bleibe, weil ich müde bin.", "de.subordinate", ["weil"]),
    (
        "de",
        "Ich habe das Buch gestern gekauft und er hat es gehört.",
        "de.perfect",
        ["gekauft", "gehört"],
    ),
    ("de", "Wir sind spät aufgestanden und gegangen.", "de.perfect", ["aufgestanden"]),
    # A participle that is also the infinitive.
    (
        "de",
        "Ich habe es vergessen, und er hat Geld bekommen.",
        "de.perfect",
        ["vergessen", "bekommen"],
    ),
    ("de", "Ich hatte es vergessen.", "de.pluperfect", ["vergessen"]),
    # sein: only verbs of movement and change (ist gegangen), not a state (ist verkauft).
    (
        "de",
        "Er ist gestern gegangen, wir sind angekommen und es ist passiert.",
        "de.perfect",
        ["gegangen", "angekommen", "passiert"],
    ),
    ("de", "Sie war gegangen und er hatte gegessen.", "de.pluperfect", ["gegangen", "gegessen"]),
    # French
    (
        "fr",
        "J'ai parlé avec elle, puis elle est partie.",
        "fr.passe_compose",
        ["ai parlé"],
    ),
    # A participle agreeing with what comes before it.
    ("fr", "Je les ai vus, puis je l'ai prise.", "fr.passe_compose", ["ai vus", "ai prise"]),
    ("fr", "Je n'ai pas fini.", "fr.passe_compose", ["ai pas fini"]),
    ("fr", "Quand j'étais petit, je parlais beaucoup.", "fr.imperfect", ["étais", "parlais"]),
    (
        "fr",
        "Demain je parlerai et il sera là; nous irons.",
        "fr.future",
        ["parlerai", "sera", "irons"],
    ),
    ("fr", "Je vais partir et on va le manger.", "fr.near_future", ["vais partir", "va le manger"]),
    (
        "fr",
        "Je parlerais si je pouvais; ce serait bien.",
        "fr.conditional",
        ["parlerais", "serait"],
    ),
    ("fr", "Il faut que je sois là et qu'il fasse beau.", "fr.subjunctive", ["sois", "fasse"]),
    (
        "fr",
        "Il reviendra demain et je deviendrai médecin.",
        "fr.future",
        ["reviendra", "deviendrai"],
    ),
    # Spelling changes: acheter, appeler.
    (
        "fr",
        "Nous appellerions et j'achèterais du pain.",
        "fr.conditional",
        ["appellerions", "achèterais"],
    ),
    ("fr", "Je connaissais Marc, mais je ne le connais plus.", "fr.imperfect", ["connaissais"]),
    # être: verbs of movement and change, and reflexive verbs; not a state (est fatiguée).
    (
        "fr",
        "Il est parti, elle s'est levée et nous nous sommes lavés.",
        "fr.passe_etre",
        ["est parti", "est levée", "sommes lavés"],
    ),
    ("fr", "Il n'est pas encore revenu.", "fr.passe_etre", ["est pas encore revenu"]),
    (
        "fr",
        "Je vais le voir et elle va bien chercher du pain.",
        "fr.near_future",
        ["vais le voir", "va bien chercher"],
    ),
    # Russian
    ("ru", "Он читал книгу, а она пошла домой.", "ru.past", ["читал", "пошла"]),
    ("ru", "Я буду читать, а он будет работать.", "ru.future", ["буду читать", "будет работать"]),
    ("ru", "Я бы пошёл, если бы знал.", "ru.conditional", ["бы", "бы"]),
    ("ru", "Читай! Скажите, идите сюда.", "ru.imperative", ["читай", "скажите", "идите"]),
    ("ru", "Читая книгу, он улыбался; прочитав её, ушёл.", "ru.gerund", ["читая", "прочитав"]),
    (
        "ru",
        "Улыбаясь, она вернулась; вернувшись домой, неся сумку.",
        "ru.gerund",
        ["улыбаясь", "вернувшись", "неся"],
    ),
    (
        "ru",
        "Этот поезд быстрее и лучше, более удобный.",
        "ru.comparative",
        ["быстрее", "лучше", "более"],
    ),
    ("ru", "Улыбаясь, она вернулась, неся сумку.", "ru.gerund", ["улыбаясь", "неся"]),
    # The Russian course's points.
    ("ru", "Это моя сестра, а это кофе.", "ru.to_be", ["это", "это"]),
    ("ru", "Это не окно.", "ru.to_be", ["это"]),
    ("ru", "Сейчас я читаю, а они слушают музыку.", "ru.present", ["читаю", "слушают"]),
    ("ru", "Ты дома? А вы где?", "ru.formal", ["ты", "вы"]),
    ("ru", "Чья это книга? Это моя книга, а не ваша.", "ru.possessive", ["чья", "моя", "ваша"]),
    ("ru", "У меня есть кот. У моего брата есть собака.", "ru.have", ["есть", "есть"]),
    ("ru", "Я не люблю пиво.", "ru.ne", ["не"]),
    (
        "ru",
        "Здесь нет хорошего кафе, и нет воды.",
        "ru.there_isnt",
        ["нет хорошего кафе", "нет воды"],
    ),
    ("ru", "Два билета и пять больших яблок.", "ru.numbers", ["два билета", "пять больших яблок"]),
    ("ru", "Мои друзья любят книги, а эти книги новые.", "ru.plural", ["друзья", "книги"]),
    ("ru", "Я иду в школу, а завтра поеду в Москву.", "ru.motion", ["иду", "поеду"]),
    ("ru", "Я думаю, что это хорошая идея.", "ru.that", ["что"]),
    ("ru", "Я возьму эту куртку и тот красный свитер.", "ru.demonstratives", ["эту", "тот"]),
    ("ru", "Мне холодно, а тебе очень жарко?", "ru.feel", ["мне холодно", "тебе очень жарко"]),
    ("ru", "Надо идти. Здесь нельзя курить.", "ru.impersonal", ["надо", "нельзя"]),
    ("ru", "Каждый день я хожу в парк и езжу на работу.", "ru.motion_often", ["хожу", "езжу"]),
    ("ru", "Это самая красивая река.", "ru.superlative", ["самая"]),
    ("ru", "У меня болит голова и болят глаза.", "ru.hurts", ["болит", "болят"]),
    ("ru", "Собака, которую я люблю.", "ru.relative", ["которую"]),
    ("ru", "Я дома, потому что идёт дождь.", "ru.because", ["потому что"]),
    ("ru", "Если хочешь, приходи.", "ru.if", ["если"]),
    ("ru", "Я коплю деньги, чтобы путешествовать.", "ru.purpose", ["чтобы"]),
    # Greek
    ("el", "Θα πάω αύριο.", "el.tha", ["θα"]),
    ("el", "Θέλω να φύγω.", "el.na", ["να"]),
    ("el", "Χθες έγραψα ένα γράμμα και πήγαμε σινεμά.", "el.past", ["έγραψα", "πήγαμε"]),
    ("el", "Έχω γράψει το γράμμα.", "el.perfect", ["έχω γράψει"]),
    ("el", "Κάθε μέρα έγραφα και διάβαζα.", "el.imperfect", ["έγραφα", "διάβαζα"]),
    ("el", "Χθες γράψαμε και μείναμε εκεί.", "el.past", ["γράψαμε", "μείναμε"]),
    ("el", "Είχαν φύγει νωρίς.", "el.pluperfect", ["είχαν φύγει"]),
    # Polish
    ("pl", "Byłem w domu, a ona poszła do sklepu.", "pl.past", ["byłem", "poszła"]),
    ("pl", "Jutro będę czytać.", "pl.future", ["będę"]),
    ("pl", "Chciałbym kawę, gdyby była.", "pl.conditional", ["chciałbym", "gdyby"]),
    ("pl", "Czy masz czas?", "pl.czy", ["czy"]),
    ("pl", "Chcę iść, ale muszę pracować.", "pl.modals", ["chcę iść", "muszę pracować"]),
    (
        "pl",
        "Chcę zobaczyć ten koc, ale muszę uciec.",
        "pl.modals",
        ["chcę zobaczyć", "muszę uciec"],
    ),
    ("pl", "Skąd pani jest? Dziękuję panu.", "pl.formal", ["pani", "panu"]),
    (
        "pl",
        "Mój brat i nasza mama mają moje książki. Czyja to kurtka?",
        "pl.possessive",
        ["mój", "nasza", "moje", "czyja"],
    ),
    ("pl", "Idę do sklepu, a potem pojedziemy do Warszawy.", "pl.motion", ["idę", "pojedziemy"]),
    ("pl", "Myślę, że to dobry pomysł.", "pl.that", ["że"]),
    ("pl", "Wezmę ten płaszcz i tę kurtkę.", "pl.demonstratives", ["ten", "tę"]),
    ("pl", "Trzeba dodać sól. Tu można parkować.", "pl.impersonal", ["trzeba", "można"]),
    ("pl", "To pies, który szczeka, i książka, którą czytam.", "pl.relative", ["który", "którą"]),
    ("pl", "Jestem zmęczony, bo dużo pracuję.", "pl.because", ["bo"]),
    ("pl", "Jeśli będzie ładnie, pójdziemy na spacer.", "pl.if", ["jeśli"]),
    ("pl", "Oszczędzam, żeby podróżować.", "pl.purpose", ["żeby"]),
    # Norwegian
    ("nb", "Jeg var hjemme og spiste; vi bodde der.", "nb.past", ["var", "spiste", "bodde"]),
    ("nb", "Jeg snakket med henne.", "nb.past", ["snakket"]),
    ("nb", "Jeg har vært der og har ikke spist.", "nb.perfect", ["har vært", "har ikke spist"]),
    ("nb", "Vi har fløyet til Oslo.", "nb.perfect", ["har fløyet"]),
    ("nb", "Hun hadde gått.", "nb.pluperfect", ["hadde gått"]),
    ("nb", "Vi skal reise, og det kommer til å regne.", "nb.future", ["skal", "kommer til å"]),
    ("nb", "Huset blir solgt, og bilen selges.", "nb.passive", ["blir solgt", "selges"]),
]


@pytest.mark.parametrize(("language", "text", "point", "matches"), CASES)
def test_each_point_is_found(language: Code, text: str, point: str, matches: list[str]) -> None:
    assert found(text, language).get(point) == matches


@pytest.mark.parametrize(
    ("language", "text", "point"),
    [
        ("de", "Das ist eine gute Idee, und das Essen ist warm.", "de.past"),
        ("de", "Er ist gut.", "de.perfect"),
        ("fr", "Mais jamais en français.", "fr.imperfect"),
        ("fr", "Nous étudions ici et vous étudiez.", "fr.imperfect"),  # étudiions is the imperfect
        ("fr", "Il parle et elle chante.", "fr.subjunctive"),  # present looks like subjunctive
        ("ru", "Вы говорите по-русски.", "ru.imperative"),  # you speak
        ("ru", "У матери нет радости.", "ru.imperative"),
        ("ru", "Вдруг слышится шум. Он учится, а они находятся дома.", "ru.gerund"),  # -ся
        ("el", "Όταν έρθει η μέρα.", "el.past"),
        ("pl", "To jest mała szkoła.", "pl.past"),
        ("nb", "Eplet er rødt.", "nb.past"),  # a noun's -et
        # A participle after sein or être is a state, not a perfect: only verbs of movement and
        # change (and reflexive ones) form it that way.
        ("de", "Das Auto ist verkauft und die Tür ist geöffnet.", "de.perfect"),
        ("de", "Der Tisch ist gedeckt, und das Geschäft ist geschlossen.", "de.perfect"),
        ("de", "Das Haus war verkauft.", "de.pluperfect"),
        ("fr", "Elle est fatiguée et il est fini.", "fr.passe_etre"),
        ("fr", "La porte est fermée et il est surpris.", "fr.passe_etre"),
        ("fr", "Elle est partie.", "fr.passe_compose"),  # a point of its own
        # German: present tenses of ge- and prefixed verbs end like a participle (geht, beginnt),
        # and a plural verb after werden is a present tense, not an infinitive.
        ("de", "Das Wetter ist schön, und es geht mir gut.", "de.perfect"),
        ("de", "Wir sind müde, aber es geht.", "de.perfect"),
        ("de", "Ich habe Hunger, und der Film beginnt gleich.", "de.perfect"),
        ("de", "Er hat Geld und sie gehört zu uns.", "de.perfect"),
        ("de", "Die Bücher sind alt, und sie gehören mir.", "de.perfect"),
        ("de", "Es wird dunkel, und wir gehen nach Hause.", "de.future"),
        # French: nouns ending like a participle (une pensée), places after aller, and the
        # present of connaître, which ends like an imperfect.
        ("fr", "J'ai une pensée pour toi.", "fr.passe_compose"),
        ("fr", "Il a une dictée demain.", "fr.passe_compose"),
        ("fr", "Je vais à la mer et nous allons au théâtre.", "fr.near_future"),
        ("fr", "Il va chez sa mère. Je vais au centre.", "fr.near_future"),
        ("fr", "Elle va en Angleterre en octobre, et en voiture.", "fr.near_future"),
        ("fr", "Je connais ce quartier et tu connais Marc.", "fr.imperfect"),
        ("fr", "Elle apparaît et il disparaît: je disparais aussi.", "fr.imperfect"),
        # Russian: -ее and -ей of an -ий adjective are the neuter and the feminine, not a
        # comparative; будет before a noun isn't a compound future; -ся presents, imperatives
        # and feminine participles aren't verbal adverbs.
        ("ru", "Это хорошее место, и у меня синее платье.", "ru.comparative"),
        ("ru", "Я говорю с хорошей учительницей о последней неделе.", "ru.comparative"),
        ("ru", "Домашнее задание и будущее.", "ru.comparative"),
        ("ru", "У нас будет возможность и радость.", "ru.future"),
        ("ru", "Завтра будет ночь, и будет пять часов.", "ru.future"),
        ("ru", "Он учится, а они находятся дома.", "ru.gerund"),
        ("ru", "Здесь ведется работа, а там вводятся правила.", "ru.gerund"),
        ("ru", "Возвращайся домой и занимайся спортом.", "ru.gerund"),
        ("ru", "Взятая книга и вызванная проблема.", "ru.gerund"),
        ("ru", "Он ждёт гостя.", "ru.gerund"),
        # это before a neuter noun is as often "this", есть without у as often "to eat", что as often
        # "what", and a который that opens the line asks which; нет on its own is "no", a perfective
        # verb's present forms are its future, and чтобы after хочу says what someone wants done.
        ("ru", "Это окно открыто.", "ru.to_be"),
        ("ru", "Я хочу есть.", "ru.have"),
        ("ru", "Что это? Что ты читаешь?", "ru.that"),
        ("ru", "Который час?", "ru.relative"),
        ("ru", "Нет, я не хочу.", "ru.there_isnt"),
        ("ru", "Я прочитаю книгу и позвоню.", "ru.present"),
        ("ru", "Я хочу, чтобы ты пришёл.", "ru.purpose"),
        ("ru", "Тем более после того, как это есть.", "ru.demonstratives"),
        ("ru", "Сегодня холодно.", "ru.feel"),
        ("ru", "Нет книги.", "ru.plural"),
        # Greek: the present's we, you-plural and colloquial they end like a past's -ε, and a
        # command can end like one; έχει σπίτι και μένει is a present, not a perfect.
        ("el", "Γράφουμε ένα γράμμα και μένουμε στην Αθήνα.", "el.past"),
        ("el", "Εμείς μιλάμε ελληνικά. Αυτοί γράφουνε.", "el.past"),
        ("el", "Θέλετε καφέ; Πατήστε εδώ.", "el.past"),
        ("el", "Πες μου. Κοίτα εδώ και σταμάτα.", "el.past"),
        ("el", "Ο φίλος μου έχει ένα σπίτι και μένει εκεί.", "el.perfect"),
        ("el", "Χθες έγραψα ένα γράμμα.", "el.imperfect"),
        ("el", "Κάθε μέρα έγραφα.", "el.past"),
        ("el", "Έχω δουλειά και θέλει να έρθει.", "el.perfect"),
        # Polish: a noun in -c after a verb that takes an infinitive.
        ("pl", "Lubię noc i lubię ten owoc.", "pl.modals"),
        ("pl", "Chcę ten koc i ojciec ma pałac.", "pl.modals"),
        # To is as often "it" as "this", ci as often "to you" as "these"; a który that opens the
        # line asks which; żeby after chcę says what someone wants done, not what something is for.
        ("pl", "To jest dom. Życzę ci zdrowia.", "pl.demonstratives"),
        ("pl", "Który chcesz?", "pl.relative"),
        ("pl", "Chcę żeby przyszedł.", "pl.purpose"),
        # Norwegian: a neuter noun with its article (huset) isn't a past tense after det, and an
        # adjective like nytt isn't a participle.
        ("nb", "Det huset er stort, og det barnet er søtt.", "nb.past"),
        ("nb", "Vi har nytt hus og fritt valg.", "nb.perfect"),
    ],
)
def test_look_alikes_are_left_alone(language: Code, text: str, point: str) -> None:
    assert point not in found(text, language)


# Present-tense texts, so a point found here would send a draft back for grammar it doesn't use.
PLAIN = {
    "de": "Ich nehme einen Kaffee. Die Bedienung ist nett, und das Wetter ist schön. Die Kinder "
    "spielen im Garten, die Katze schläft. Die rechte Seite ist frei. Er ist gut gelaunt. Das "
    "Wetter ist schön, und es geht mir gut. Es wird dunkel, und wir gehen nach Hause.",
    "fr": "Je prends un café. Le serveur est gentil et il fait beau. Nous sommes assis dehors. "
    "Les enfants jouent, le chat dort. Mais c'est vrai, elle est jolie et il est petit. Je "
    "connais ce quartier. Je vais à la mer chez ma mère, et nous allons au théâtre en octobre.",
    "ru": "Я хочу кофе. Официант вежливый, и сегодня хорошая погода. Дети играют в саду, кошка "
    "спит. У меня нет времени. Вы говорите по-русски? Мама и дочь дома. Это хорошее место, у "
    "меня есть синее платье и домашнее задание. Он учится, а они находятся дома.",
    "el": "Θέλω έναν καφέ. Ο σερβιτόρος είναι ευγενικός. Καθόμαστε έξω στον ήλιο. Τα παιδιά "
    "παίζουν στον κήπο, η γάτα κοιμάται. Όταν έρχεται η μέρα. Εμείς γράφουμε και μένουμε εδώ. "
    "Τι κάνετε; Θέλετε καφέ; Αυτοί παίζουνε στον κήπο.",
    "pl": "Poproszę kawę. Kelner jest miły, a dzisiaj jest ładna pogoda. Dzieci bawią się w "
    "ogrodzie, kot śpi. To jest mała szkoła.",
    "nb": "Jeg tar en kaffe. Kelneren er hyggelig. Barna leker i hagen, katten sover. Det blir "
    "sju euro. Huset er stort og eplet er rødt.",
}


EVERYDAY = {
    "de.sein",
    "de.present",
    "de.articles",
    "de.plural",
    "de.place",
    "de.adjectives",
    "nb.vaere",
    "nb.present",
    "nb.articles",
    "nb.definite",
    "nb.plural",
    "nb.i_paa",
    "nb.adjectives",
    "pl.present",
    "pl.plural",
    "ru.present",
    "ru.plural",
    "ru.formal",
    "ru.have",
    "ru.there_isnt",
    "fr.etre",
    "fr.present",
    "fr.articles",
    "fr.possessive",
    "fr.plural",
    "fr.adjectives",
    "fr.aller_a",
    "fr.chez",
    "fr.demonstratives",
    "fr.il_fait",
    "el.eimai",
    "el.present",
    "el.esis",
    "el.articles",
    "el.plural",
    "el.adjectives",
    "el.reflexive",
    "el.se",
}


@pytest.mark.parametrize("language", list(PLAIN))
def test_a_plain_present_tense_text_uses_no_point(language: Code) -> None:
    # Case and aspect are in every text, tense or not (test_grammar_morph.py has theirs), and so are
    # Polish's present and plural, Russian's present, you, "I have" and "there is no", French's small
    # words, German's and Norwegian's "is", present, articles, plural, places and describing words
    # (and Norwegian's ending for "the"), and Greek's of the same, with "you" and its verbs in
    # -μαι.
    assert {
        pid: m
        for pid, m in found(PLAIN[language], language).items()
        if pid not in CASE_AND_ASPECT | EVERYDAY
    } == {}


def test_a_participle_after_its_auxiliary_is_a_verb_even_when_it_is_also_a_noun() -> None:
    # Gefahren is "dangers", but after bin it's "driven".
    assert found("Ich bin in die Stadt gefahren.", "de")["de.perfect"] == ["gefahren"]
    assert found("Ich habe das Buch gelesen.", "de")["de.perfect"] == ["gelesen"]


def test_every_language_but_english_and_toki_pona_has_points_with_names_and_notes() -> None:
    for code in LANGUAGES:
        assert points_for(code) or code in ("en", "tok"), code
    for p in POINTS.values():
        assert p.name and p.note and p.example and "—" not in p.name + p.note + p.example
        assert p.id.startswith(p.language + ".")


def test_french_elisions_line_up_with_the_rendered_words() -> None:
    from franki_reader.generator import Line
    from franki_reader.reader import render
    from franki_reader.store import StoredText

    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "J'ai|parlé|à|l'homme.", "..."),),
        {},
        (),
        1.0,
        language="fr",
        grammar={"practice": ["fr.passe_compose"], "avoid": []},
    )
    lexicon: Any = lexicon_from([], "fr")
    marked = {w["text"]: w["grammar"] for w in render(text, lexicon, {})["lines"][0]["words"]}
    assert marked["ai"] == marked["parlé"] == "fr.passe_compose"
    assert marked["J'"] is None and marked["homme"] is None
