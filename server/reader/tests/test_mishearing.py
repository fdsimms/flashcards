"""What a phone's speech recognition misheard (mishearing.py)."""

import pytest

from franki_reader.languages import COURSE_LANGUAGES, Code
from franki_reader.mishearing import _NO, BY_SOUND, adds_a_no, only_spelled
from franki_reader.situations import FEEDBACK_SYSTEM


@pytest.mark.parametrize(
    ("language", "wrote", "heard", "adds"),
    [
        # The phone wrote nothing for the no.
        ("th", "ทรายครับขอบคุณนะครับ", "ไม่ใส่ครับขอบคุณนะครับ", True),
        ("es", "quiero azúcar", "no quiero azúcar", True),
        ("fr", "j'ai du sucre", "je n'ai pas de sucre", True),
        ("pl", "chcę cukru", "nie chcę cukru", True),
        ("ja", "お願いします", "いいえ、お願いします", True),
        # It wrote a word that sounds like it.
        ("th", "ใหม่ใส่ครับ", "ไม่ใส่ครับ", False),
        ("es", "lo quiero", "no quiero", False),
        ("de", "ein Zucker", "kein Zucker", False),
        # Nothing was added, or the no was there already.
        ("th", "ทรายครับ", "ใส่ครับ", False),
        ("th", "ไม่ทรายครับ", "ไม่ใส่ครับ", False),
        ("es", "¡No, gracias!", "No, muchas gracias", False),
        ("tok", "mi wile", "mi wile ala", False),
    ],
)
def test_a_no_the_phone_wrote_no_word_for(
    language: Code, wrote: str, heard: str, adds: bool
) -> None:
    assert adds_a_no(language, wrote, heard) is adds


def test_every_course_language_has_its_words_for_no() -> None:
    assert set(_NO) == COURSE_LANGUAGES


def test_a_conversation_goes_by_the_sound_too() -> None:
    assert BY_SOUND in FEEDBACK_SYSTEM


@pytest.mark.parametrize(
    ("language", "said", "corrected", "only"),
    [
        ("es", "Si hay un televisor", "Sí, hay un televisor.", True),
        ("es", "que es eso", "¿Qué es eso?", True),
        ("es", "si si hay uno", "Sí, hay uno.", True),
        ("es", "yo hablo con el ayer", "Yo habló con él ayer.", False),
        ("es", "si hay un mesa", "Sí, hay una mesa.", False),
        ("ru", "еще раз", "Ещё раз.", True),
        ("fr", "il va a Paris", "Il va à Paris.", True),
        ("th", "ใช่", "ไช่", False),
    ],
)
def test_the_phones_spelling_is_no_mistake(
    language: Code, said: str, corrected: str, only: bool
) -> None:
    assert only_spelled(language, said, corrected) is only
