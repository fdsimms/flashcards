"""The points of the German course: each is found in a sentence that uses it, and a word with another
job is left alone. German's tenses and cases are in test_grammar_europe.py and
test_grammar_morph.py."""

import pytest
from test_grammar_europe import found

from franki_reader import grammar_german
from franki_reader.grammar import POINTS

CASES: list[tuple[str, str, list[str]]] = [
    ("Ich bin müde. Bist du aus Kanada? Wir sind hier.", "sein", ["bin", "bist", "sind"]),
    ("Ich lerne Deutsch, und wir wohnen in Berlin.", "present", ["lerne", "wohnen"]),
    ("Sprichst du Englisch? Wann fängt der Film an?", "present", ["sprichst", "fängt"]),
    ("Hallo, wohnst du hier?", "du_sie", ["du"]),
    ("Entschuldigung, sprechen Sie Englisch?", "du_sie", ["sie"]),
    ("Der Hund und eine Katze.", "articles", ["der", "eine"]),
    ("Das ist meine Schwester, und das ist ihr Bruder.", "possessive", ["meine", "ihr"]),
    ("Das ist sein Bruder.", "possessive", ["sein"]),
    ("Ich habe einen Bruder. Hast du Hunger?", "haben", ["habe", "hast"]),
    ("Ich mag Hunde. Magst du Tee?", "moegen", ["mag", "magst"]),
    ("Ich rauche nicht.", "nicht", ["nicht"]),
    ("Zwei Äpfel und drei Eier.", "plural", ["zwei äpfel", "drei eier"]),
    ("Die Bücher sind alt. Meine Augen sind blau.", "plural", ["die bücher", "meine augen"]),
    ("Ich trinke keine Milch. Das ist kein Problem.", "kein", ["keine", "kein"]),
    ("Es gibt hier einen Markt. Gibt es Brot?", "es_gibt", ["es gibt", "gibt es"]),
    (
        "Er ist in der Küche. Der Schlüssel liegt auf dem Tisch, das Buch im Schrank.",
        "place",
        ["in der", "auf dem", "im"],
    ),
    (
        "Der Tisch ist neu. Das ist ein gutes Buch und eine neue Lampe.",
        "adjectives",
        ["neu", "gutes", "neue"],
    ),
    ("Ich möchte zum Bahnhof. Wir fahren zur Schule.", "zum_zur", ["zum", "zur"]),
    ("Ich arbeite gerade.", "gerade", ["gerade"]),
    ("Ich schwimme gern.", "gern", ["gern"]),
    ("Ich glaube, dass das der Film ist.", "dass", ["dass"]),
    ("Dieser Pullover ist teuer, ich nehme diese Jacke.", "dieser", ["dieser", "diese"]),
    ("Der Mantel? Ich nehme ihn. Die Jacke? Ich nehme sie.", "ihn_sie_es", ["ihn", "sie"]),
    ("Das Kleid? Ich nehme es.", "ihn_sie_es", ["es"]),
    (
        "Es ist sehr windig. Heute ist es kalt. Es regnet.",
        "es_ist",
        ["es ist", "ist es", "es regnet"],
    ),
    ("Mir ist kalt. Ist dir warm?", "mir_ist", ["mir ist", "ist dir"]),
    ("Ich stehe früh auf. Ich rufe meine Mutter an.", "separable", ["auf", "an"]),
    ("Ich rufe dich morgen an und komme mit.", "separable", ["an", "mit"]),
    ("Ich wasche mich, und er freut sich.", "reflexive", ["mich", "sich"]),
    ("Wir treffen uns um acht.", "reflexive", ["uns"]),
    ("Komm bitte! Bitte hör mir zu.", "imperative", ["komm", "hör"]),
    ("Mach bitte die Tür auf.", "imperative", ["mach"]),
    ("Kommen Sie bitte!", "imperative", ["kommen"]),
    ("Hier kann man parken. Man darf nicht rauchen.", "man_kann", ["kann man", "man darf"]),
    ("Danke für den Kaffee. Ohne Zucker, bitte.", "fuer", ["für", "ohne"]),
    ("Ich spare, um zu reisen.", "um_zu", ["um"]),
    ("Um einzukaufen, brauche ich Geld.", "um_zu", ["um"]),
    ("Das ist die größte Insel. Er ist der beste Koch.", "superlative", ["größte", "beste"]),
    ("Dieser Strand ist am schönsten.", "superlative", ["schönsten"]),
    ("Mein Kopf tut weh. Meine Augen tun weh.", "tut_weh", ["weh", "weh"]),
    ("Der Hund, den ich mag. Die Frau, die hier wohnt.", "relative", ["den", "die"]),
    ("Er ist größer als ich.", "comparative", ["größer"]),
    ("Ich habe vergessen, zu fragen.", "zu_infinitive", ["zu fragen"]),
    ("Ich habe vergessen, dich anzurufen.", "zu_infinitive", ["anzurufen"]),
    ("Ich hoffe, dass du kommst. Danke, dass du hilfst.", "hoffe_dass", ["dass", "dass"]),
    ("Ich möchte, dass du mitkommst.", "hoffe_dass", ["dass"]),
    ("Wenn du Zeit hast, können wir spielen.", "wenn", ["wenn"]),
]


@pytest.mark.parametrize(("text", "point", "matches"), CASES)
def test_each_point_of_the_german_course_is_found(
    text: str, point: str, matches: list[str]
) -> None:
    assert found(text, "de").get(f"de.{point}") == matches


LOOK_ALIKES: list[tuple[str, str]] = [
    ("Ich bin nach Hause gegangen.", "sein"),  # the perfect's helper
    ("Das ist sein Bruder und ihr Hund.", "present"),
    ("Ich will hier sein.", "possessive"),  # to be, not his
    ("Können wir gehen?", "present"),
    ("Ich will arbeiten.", "present"),
    ("Die Liebe ist schön.", "present"),  # the noun
    ("Sie kommen morgen.", "du_sie"),  # they
    ("Die Jacke? Ich nehme sie.", "du_sie"),
    ("Ist das eine Lampe? Das ist nett.", "plural"),
    ("Das ist nett.", "articles"),  # that, not the
    ("Der Hund, der bellt.", "possessive"),
    ("Ich habe Kaffee getrunken.", "haben"),  # the perfect's helper
    ("Ich möchte Kaffee.", "moegen"),
    ("Ich habe fünf Euro.", "plural"),
    ("Die Tomate ist rot.", "plural"),
    ("Um sieben gehe ich.", "plural"),
    ("Er gibt es mir.", "es_gibt"),  # he gives it to me
    ("Im Sommer fahre ich ans Meer.", "place"),  # when, and where to
    ("Ich gehe ins Bett.", "place"),
    ("Mir ist kalt.", "adjectives"),
    ("Es ist kalt.", "adjectives"),
    ("Zum Glück regnet es nicht.", "zum_zur"),  # luckily
    ("Ich habe gerade gegessen.", "gerade"),  # just, not right now
    ("Ich hätte gern einen Kaffee.", "gern"),  # I'd like
    ("Ich möchte gern schlafen.", "gern"),
    ("Ich hoffe, dass du kommst.", "dass"),
    ("Ich glaube, dass er kommt.", "hoffe_dass"),
    ("Das ist das Kleid.", "ihn_sie_es"),
    ("Sie kommt morgen.", "ihn_sie_es"),
    ("Es ist kalt.", "ihn_sie_es"),
    ("Es ist mein Hund.", "es_ist"),
    ("Mir geht es gut.", "es_ist"),
    ("Ich bin kalt.", "mir_ist"),
    ("Ich warte auf dem Platz.", "separable"),  # on, with its noun after it
    ("Ich muss früh aufstehen.", "separable"),
    ("Ich spiele mit den Kindern.", "separable"),
    ("Er ist weg.", "separable"),  # no verb it came off
    ("Ich mag dich.", "reflexive"),  # you, not myself
    ("Ich treffe dich um acht.", "reflexive"),
    ("Lerne ich heute?", "imperative"),
    ("Danke, bitte.", "imperative"),
    ("Kommen Sie aus Berlin?", "imperative"),
    ("Der Mann kann kochen.", "man_kann"),
    ("Man sagt das nicht.", "man_kann"),
    ("Was für ein Auto ist das?", "fuer"),  # what kind of
    ("Um sieben gehe ich zu dir.", "um_zu"),  # at seven
    ("Letzte Woche war ich krank.", "superlative"),
    ("Nächste Woche fahre ich nach Wien.", "superlative"),
    ("Das ist ein schöner Tag.", "comparative"),  # an ending, not more
    ("Als Kind war ich schüchtern.", "comparative"),
    ("Ich gebe der Frau das Buch.", "relative"),
    ("Ich spare, um zu reisen.", "zu_infinitive"),
    ("Ich gehe zu dir.", "zu_infinitive"),
    ("Als ich kam, war er schon weg.", "wenn"),
]


@pytest.mark.parametrize(("text", "point"), LOOK_ALIKES)
def test_a_german_word_with_another_job_is_left_alone(text: str, point: str) -> None:
    assert f"de.{point}" in POINTS
    assert f"de.{point}" not in found(text, "de")


def test_every_finder_has_a_sentence_it_finds() -> None:
    assert {f"de.{point}" for _, point, _ in CASES} == set(grammar_german.FINDERS)
