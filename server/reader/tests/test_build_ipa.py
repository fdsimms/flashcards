"""scripts/build_ipa.py's choice of an English pronunciation: Wiktionary lists one per accent."""

import importlib.util
from pathlib import Path
from typing import Any

_SCRIPT = Path(__file__).parent.parent / "scripts" / "build_ipa.py"
_spec = importlib.util.spec_from_file_location("build_ipa", _SCRIPT)
assert _spec and _spec.loader
build_ipa: Any = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_ipa)


def sound(ipa: str, *tags: str, note: str = "") -> dict[str, object]:
    return {
        "ipa": ipa,
        **({"tags": list(tags)} if tags else {}),
        **({"note": note} if note else {}),
    }


def test_general_american_is_taken_before_any_other_accent() -> None:
    tomato = [
        sound("/təˈmɑː.təʊ/", "Australia", "Received-Pronunciation"),
        sound("/təˈmeɪ.toʊ/", "US"),
        sound("[-ma-]", "Canada"),
    ]
    assert build_ipa.pick_english(tomato) == ("/təˈmeɪ.toʊ/", True)
    both = [sound("/ˈwɔːtə/", "Received-Pronunciation"), sound("/ˈwɔ.tɚ/", "General-American")]
    assert build_ipa.pick_english(both) == ("/ˈwɔ.tɚ/", True)


def test_an_accent_named_only_in_the_note_counts() -> None:
    cant = [
        sound("/kɑːnt/", "Received-Pronunciation", note="trap–bath split"),
        sound("/kaːnt/", note="trap–bath split; Wales, Older Boston"),
        sound("/kænt/", note="without the trap–bath split; US, Canada"),
    ]
    assert build_ipa.pick_english(cant) == ("/kænt/", True)
    house = [sound("/hæʊ̯s/", note="Southern US, Midland US"), sound("/haʊs/")]
    assert build_ipa.pick_english(house) == ("/haʊs/", True)


def test_the_phonemic_form_comes_before_a_phonetic_one() -> None:
    i = [sound("[aj]", "General-American"), sound("/aɪ/")]
    assert build_ipa.pick_english(i) == ("/aɪ/", True)
    assert build_ipa.pick_english([sound("/ði/ [ðɪj]", "General-American")]) == ("/ði/", True)


def test_a_letters_name_and_a_weak_form_are_passed_over() -> None:
    a = [sound("/eɪ/", "US", "letter", "name"), sound("/ə/", "phoneme")]
    assert build_ipa.pick_english(a) is None
    you = [
        sound("/jə/", "General-American", note="weak form"),
        sound("/ju/", "General-American", note="strong form"),
    ]
    assert build_ipa.pick_english(you) == ("/ju/", True)
    # Only a weak form: better than none.
    assert build_ipa.pick_english(you[:1]) == ("/jə/", True)


def test_british_is_the_fallback_and_another_accent_is_none() -> None:
    assert build_ipa.pick_english([sound("/ɒn/", "Received-Pronunciation")]) == ("/ɒn/", False)
    assert build_ipa.pick_english([sound("/t̪oː/", "India")]) is None
    assert build_ipa.pick_english([]) is None


def test_the_other_languages_take_the_first_with_no_region() -> None:
    assert build_ipa.pick([sound("/a/", "Austria"), sound("/b/"), sound("/c/")]) == "/b/"
    assert build_ipa.pick([sound("/a/", "Austria")]) == "/a/"
