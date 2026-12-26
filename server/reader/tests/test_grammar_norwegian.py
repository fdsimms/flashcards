"""The points of the Norwegian course: each is found in a sentence that uses it, and a word with
another job is left alone. Norwegian's tenses and passive are in test_grammar_europe.py."""

import pytest
from test_grammar_europe import found

from franki_reader import grammar_norwegian
from franki_reader.grammar import POINTS

CASES: list[tuple[str, str, list[str]]] = [
    ("Jeg er student. Er du fra Norge?", "vaere", ["er", "er"]),
    ("Jeg heter Kari og bor i Bergen.", "present", ["heter"]),
    ("Hunden sover. Broren min jobber mye.", "present", ["sover", "jobber"]),
    ("Hun baker kaker, og hva gjør du?", "present", ["baker", "gjør"]),
    ("Snakker du norsk?", "questions", ["snakker du"]),
    ("Hei, leser du mye?", "questions", ["leser du"]),
    ("Hvor mye koster osten?", "questions", ["hvor mye koster"]),
    ("Jeg har en hund og ei jente.", "articles", ["en", "ei"]),
    ("Hunden er her, og boka er i skuffen.", "definite", ["hunden", "boka", "skuffen"]),
    ("Bildet og hodet og barna.", "definite", ["bildet", "hodet", "barna"]),
    ("Broren min og huset ditt.", "possessive", ["min", "ditt"]),
    ("Huset hennes er stort. Dette er katten vår.", "possessive", ["hennes", "vår"]),
    ("Jeg liker kaffe. Hun likte filmen.", "like", ["liker", "likte"]),
    ("Jeg vil ikke betale.", "ikke", ["ikke"]),
    ("Fem epler, to egg og nye bøker.", "plural", ["epler", "egg", "bøker"]),
    ("De er lærere. To menn sover.", "plural", ["lærere", "menn"]),
    ("Det er en butikk her. Er det mange her?", "det_er", ["det er", "er det"]),
    ("Det er ikke noe melk. Det finnes mat.", "det_er", ["det er", "det finnes"]),
    ("Boken er på bordet, under lampen i stua.", "i_paa", ["på", "under", "i"]),
    ("Jeg har en ny bil. Huset er nytt.", "adjectives", ["ny", "nytt"]),
    ("Nå leser jeg.", "word_order", ["leser jeg"]),
    ("I går jobbet jeg ikke.", "word_order", ["jobbet jeg"]),
    ("Hvis du har tid, kan vi spise.", "word_order", ["kan vi"]),
    ("Gå rett fram og sving til høyre.", "imperative", ["gå", "sving"]),
    ("Kom hit!", "imperative", ["kom"]),
    ("Ikke kjør!", "imperative", ["ikke kjør"]),
    ("Dans, er du snill.", "imperative", ["dans"]),
    ("Jeg liker å lese og prøver å sove.", "infinitive", ["å lese", "å sove"]),
    ("Jeg tror at det er dyrt.", "at", ["at"]),
    ("Kan du hjelpe meg? Jeg ringte henne.", "object_pronouns", ["meg", "henne"]),
    ("Han ga deg en bok.", "object_pronouns", ["deg"]),
    ("Jeg tar denne jakken og det skjørtet.", "demonstratives", ["denne", "det"]),
    ("Dette er broren min.", "demonstratives", ["dette"]),
    ("Vil du ha den nye jakken?", "double_definite", ["den nye jakken"]),
    ("Det store huset er mitt.", "double_definite", ["det store huset"]),
    ("Jakken? Jeg tar den.", "den_det", ["den"]),
    ("Skjørtet? Jeg tar det.", "den_det", ["det"]),
    ("Det er veldig kaldt i dag.", "det_regner", ["det er veldig kaldt"]),
    ("Om våren regner det mye.", "det_regner", ["regner det"]),
    ("Jeg legger meg tidlig.", "reflexive", ["meg"]),
    ("Når legger du deg? Hun skynder seg.", "reflexive", ["deg", "seg"]),
    ("Skynd deg!", "reflexive", ["deg"]),
    ("Jeg har på meg en jakke.", "reflexive", ["meg"]),
    ("Pleier du å svømme? Jeg pleide å løpe.", "pleier", ["pleier", "pleide"]),
    ("Her kan man sitte.", "man", ["man"]),
    ("Jeg sparer penger for å reise.", "for_aa", ["for å"]),
    ("Jeg skriver for ikke å glemme.", "for_aa", ["for ikke å"]),
    ("Den største øya er den fineste.", "superlative", ["største", "fineste"]),
    ("Jeg liker kaffe best.", "superlative", ["best"]),
    ("Jeg har vondt i hodet. Det gjør vondt.", "vondt", ["vondt", "vondt"]),
    ("Fuglen som jeg liker synger.", "som", ["som"]),
    ("Mannen som bor her er snill.", "som", ["som"]),
    ("Jeg blir hjemme fordi jeg må jobbe.", "fordi", ["fordi"]),
    ("Han er høyere enn meg.", "comparative", ["høyere", "enn"]),
    ("Boken er mer interessant.", "comparative", ["mer"]),
    ("Noen ringte da jeg sov.", "da", ["da"]),
    ("Jeg vil at du skal komme.", "vil_at", ["vil at"]),
    ("Hun ville ikke at vi skulle gå.", "vil_at", ["ville ikke at"]),
    ("Hvis det regner, blir jeg hjemme.", "hvis", ["hvis"]),
    ("Hvis jeg var deg, ville jeg vente.", "ville", ["ville"]),
    ("Det ville vært fint.", "ville", ["ville"]),
]


@pytest.mark.parametrize(("text", "point", "matches"), CASES)
def test_each_point_of_the_norwegian_course_is_found(
    text: str, point: str, matches: list[str]
) -> None:
    assert found(text, "nb").get(f"nb.{point}") == matches


LOOK_ALIKES: list[tuple[str, str]] = [
    ("Jeg var hjemme.", "vaere"),
    ("To kaker og fem flasker.", "present"),  # plurals, which end as the present does
    ("Han er lærer.", "present"),
    ("Hun jobber som lærer.", "som"),  # as a teacher
    ("Jeg har spist.", "present"),  # the perfect's helper
    ("Når jeg kommer hjem, spiser jeg.", "questions"),  # when, not asking
    ("Kom hit!", "questions"),
    ("Kom hit!", "past"),
    ("En av dem er her.", "articles"),  # one of them
    ("Jeg er sulten, og døren er åpen.", "vondt"),
    ("Jeg er sulten.", "definite"),
    ("Jeg har snakket og kommet.", "definite"),  # participles
    ("I vår flyttet vi.", "possessive"),  # this spring
    ("Bilene er like store.", "like"),  # equally
    ("Hun baker mye.", "plural"),
    ("Han er eldre.", "plural"),
    ("Har du noen gang vært her?", "plural"),
    ("Det er en butikk.", "det_er"),  # it's a shop
    ("Det er boken.", "det_er"),
    ("I dag jobber jeg.", "i_paa"),  # when
    ("Jeg venter på bussen.", "i_paa"),
    ("Jeg har vondt i hodet.", "i_paa"),
    ("Den nye bilen er her.", "adjectives"),
    ("Han er høyere.", "adjectives"),
    ("Jeg tror du kommer.", "word_order"),
    ("Snakker du norsk?", "word_order"),
    ("Vent, er du snill.", "word_order"),
    ("Hvor bor du?", "word_order"),
    ("Takk for maten.", "imperative"),  # takke's command too
    ("Kommer du?", "imperative"),
    ("Jeg pleier å lese.", "infinitive"),
    ("Jeg kommer ikke til å jobbe.", "infinitive"),
    ("Jeg sparer for å reise.", "infinitive"),
    ("Jeg vil at du skal komme.", "at"),
    ("Jeg tror at du kommer.", "vil_at"),
    ("Jeg legger meg.", "object_pronouns"),  # myself
    ("Han ringer meg.", "reflexive"),  # me, not myself
    ("Den nye jakken er fin.", "demonstratives"),
    ("Den er ny.", "demonstratives"),
    ("Den jakken er fin.", "double_definite"),
    ("Den jakken er fin.", "den_det"),
    ("Det er kaldt.", "den_det"),
    ("Hva koster det?", "den_det"),
    ("Det er en jakke.", "det_regner"),
    ("Jeg er redd for å fly.", "for_aa"),
    ("Takk for maten.", "for_aa"),
    ("Neste uke er det fest.", "superlative"),
    ("Maten smaker vondt.", "vondt"),  # tastes bad
    ("Han er like høy som meg.", "som"),
    ("De er lærere, og dere er elever.", "comparative"),
    ("Da gikk vi hjem.", "da"),  # then
    ("Ja da, det går bra.", "da"),
    ("Jeg ville reise.", "ville"),  # wanted to
    ("Vi så ville dyr.", "ville"),  # wild
    ("Jeg har vondt i hodet.", "perfect"),  # a noun built as a participle is
]


@pytest.mark.parametrize(("text", "point"), LOOK_ALIKES)
def test_a_norwegian_word_with_another_job_is_left_alone(text: str, point: str) -> None:
    assert f"nb.{point}" in POINTS
    assert f"nb.{point}" not in found(text, "nb")


@pytest.mark.parametrize(
    ("text", "point", "matches"),
    [
        ("I går jobbet jeg ikke.", "past", ["jobbet"]),
        ("Jeg kommer ikke til å jobbe.", "future", ["kommer ikke til å"]),
    ],
)
def test_word_order_does_not_hide_a_norwegian_tense(
    text: str, point: str, matches: list[str]
) -> None:
    assert found(text, "nb").get(f"nb.{point}") == matches


def test_every_finder_has_a_sentence_it_finds() -> None:
    assert {f"nb.{point}" for _, point, _ in CASES} == set(grammar_norwegian.FINDERS)
