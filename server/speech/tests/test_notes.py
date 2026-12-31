import pytest

from franki_speech.notes import names_other_sense


@pytest.mark.parametrize(
    ("entry", "notes"),
    [
        ("Dampf", "can also mean smoke"),
        ("peo", "Literally: fart.\nMexico says pedo (no hay pedo)."),
        ("ขี้", "ขี้อาย (shy). Literally means excrement, so these are informal."),
        ("anlegen", "Also: to invest (money); to create (a file, an account)."),
        ("abfallen", "Separable. Also: to fall away, to decline."),
        ("Rumpf", "Also: hull (of a ship); fuselage (of a plane)."),
        ("среда", "в среде + gen. = among\nAlso: Wednesday (в среду = on Wednesday)."),
        (
            "truc",
            "also: avoir le truc = to have the knack\nAlso: trick (un bon truc = a good trick).",
        ),
        ("ballern", "Also slang: to party hard."),
        ("fly", "The same word is also the noun fly, meaning airplane (et fly)."),
        ("greie", "Also the noun 'greie' means thing or gadget (informal)."),
        ("ape", "Also a verb: å ape etter, to copy or mimic."),
    ],
)
def test_a_second_meaning_is_found(entry: str, notes: str) -> None:
    assert names_other_sense(notes, entry)


@pytest.mark.parametrize(
    ("entry", "notes"),
    [
        ("zweifeln", "Takes the dative."),
        ("Dampf", "Also used in compounds."),
        # Phrases in the language, not meanings.
        ("como de costumbre", "Also: como siempre (as always)"),
        ("comparado con", "Also: en comparación con"),
        ("vertreten", "Also: sich den Fuß vertreten (to sprain one's ankle)."),
        ("tekst", "Also: undertekst means subtitle."),
        ("se me pasó", "Also: se me olvidó = I forgot"),
        ("кстати", "also: кстати говоря"),
        # A reading of the word's parts.
        ("น้ำแข็ง", 'literally "hard water"'),
        ("o kama pona", "Literally: come well."),
        ("เส้นชัย", "literally line of victory; เส้น line + ชัย victory"),
        # Another word, not this one as another part of speech.
        ("mangle", "Also a noun: en mangel, a shortage."),
        ("สัมภาษณ์", "Also a noun: การสัมภาษณ์, an interview."),
        ("ape", ""),
    ],
)
def test_usage_is_left_alone(entry: str, notes: str) -> None:
    assert not names_other_sense(notes, entry)


@pytest.mark.parametrize(
    ("entry", "notes"),
    [
        ("hypostasis", "In theology it means a distinct person of the Trinity."),
        ("sclerotic", "Used figuratively for institutions; medically it means hardened tissue."),
        ("jejune", "Describes writing that lacks depth; sometimes means childish."),
    ],
)
def test_a_meaning_in_one_field_is_found(entry: str, notes: str) -> None:
    assert names_other_sense(notes, entry)


@pytest.mark.parametrize(
    ("entry", "notes"),
    [
        ("cavil", "Usually followed by about or at. Also a noun: a petty objection."),
        ("ullage", "Also the amount lost by leakage or evaporation."),
        ("vellum", "Strictly calfskin. Also a smooth, heavy paper imitation."),
    ],
)
def test_a_definition_that_goes_on_in_notes_is_found(entry: str, notes: str) -> None:
    assert names_other_sense(notes, entry, definition=True)


def test_a_definition_note_keeps_its_usage() -> None:
    for notes in [
        "Also spelled withershins.",
        "Also used figuratively of wit.",
        "From Latin tenebrae. Also Tenebrae, a Holy Week service.",
        "The related adjective obtunded means drowsy.",
    ]:
        assert not names_other_sense(notes, "word", definition=True), notes
