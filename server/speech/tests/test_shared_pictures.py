import json
from pathlib import Path
from typing import Any

import pytest

from franki_speech.icons import drawing_of
from franki_speech.shared_pictures import CardPicture, pictures_in, thing_of

# The phone's half reads the same file (tests/reader/sharedPictures.test.ts).
CASES: list[dict[str, Any]] = json.loads(
    (Path(__file__).parent / "same_thing.json").read_text(encoding="utf-8")
)
HORSE, CAT = drawing_of("horse") or "", drawing_of("cat") or ""


@pytest.mark.parametrize("case", CASES, ids=lambda c: f"{c['entry']}: {c['meaning']}")
def test_what_a_word_stands_for_is_what_the_phone_says(case: dict[str, Any]) -> None:
    fields = {
        "Entry": case["entry"],
        "Meaning": case["meaning"],
        "Language": case["language"],
        "PartOfSpeech": case.get("part", ""),
    }
    assert thing_of(fields, case.get("tags", ())) == case["thing"]


class Note:
    def __init__(self, **fields: str) -> None:
        self.fields = fields
        self.tags: list[str] = []

    def items(self) -> Any:
        return self.fields.items()


class Notes:
    """A collection with these notes, by id."""

    def __init__(self, notes: dict[int, Note]) -> None:
        self.notes = notes

    def find_notes(self, query: str) -> list[int]:
        assert query == "Icon:_*"
        return [n for n, note in self.notes.items() if note.fields.get("Icon")]

    def get_note(self, nid: int) -> Note:
        return self.notes[nid]


def test_a_note_with_a_picture_for_each_meaning_gives_each_to_its_own() -> None:
    assert HORSE and CAT
    col = Notes(
        {1: Note(Entry="x", Meaning="1. horse<br>2. cat", Language="greek", Icon=f"{HORSE};{CAT}")}
    )
    assert pictures_in(col) == {
        "horse": [CardPicture(1, "x", "greek", HORSE, 1)],
        "cat": [CardPicture(1, "x", "greek", CAT, 2)],
    }


def test_a_things_pictures_are_listed_the_first_added_first() -> None:
    assert HORSE and CAT
    col = Notes(
        {
            30: Note(Entry="Pferd", Meaning="horse", Language="german", Icon=CAT),
            20: Note(Entry="koń", Meaning="a horse", Language="polish", Icon=f" {HORSE} "),
            # Nothing a card shows, or nothing to match it by.
            10: Note(Entry="caballo", Meaning="horse", Language="spanish", Icon="\U0001f434"),
            11: Note(Entry="μ", Meaning="", Language="greek", Icon=HORSE),
            12: Note(Front="horse", Icon=HORSE),
        }
    )
    assert pictures_in(col) == {
        "horse": [CardPicture(20, "koń", "polish", HORSE), CardPicture(30, "Pferd", "german", CAT)]
    }
