"""Drawing a new word's picture (card_pictures.py): what's asked, what's kept, and that a failure costs a word
its picture and nothing else."""

import anthropic
import httpx2
import pytest
from franki_speech.drawing_guide import how_to_draw
from franki_speech.icons import may_draw
from test_generator import finish
from test_note_queue import SQUIRREL, Answers, answer, pictures

from franki_reader.card_pictures import BATCH, MODEL, Word, claude_pictures

WORD = Word("squirrel", "wiewiórka", "noun")
OTHER = Word("lighthouse", "latarnia morska", "")


def drawn(fake: Answers, *words: Word) -> list[str]:
    return finish(claude_pictures(fake)("pl", list(words)))[0]  # type: ignore[arg-type]


def test_a_picture_is_drawn_by_the_instructions_both_servers_share() -> None:
    fake = Answers(answer(pictures(SQUIRREL, SQUIRREL)))
    assert drawn(fake, WORD, OTHER) == [SQUIRREL, SQUIRREL]
    (call,) = fake.calls
    assert call["model"] == MODEL and may_draw(MODEL)
    assert how_to_draw() in call["system"]
    said = call["messages"][0]["content"]
    assert "1. squirrel (Polish: wiewiórka, noun)\n2. lighthouse (Polish: latarnia morska)" in said


def test_one_that_cant_be_read_is_asked_for_once_more_by_itself() -> None:
    fake = Answers(answer(pictures(SQUIRREL, "a lighthouse")), answer({"pictures": []}))
    assert drawn(fake, WORD, OTHER) == [SQUIRREL, ""]
    assert len(fake.calls) == 2
    again = fake.calls[1]["messages"][0]["content"]
    assert "2. lighthouse" in again and "squirrel" not in again


def test_a_shape_nobody_can_see_is_left_out() -> None:
    fake = Answers(answer(pictures(f"#00000000 M0,0Z|{SQUIRREL}|#00000022~2 M1,1Z")))
    assert drawn(fake, WORD) == [SQUIRREL]


def test_many_words_go_a_few_at_a_time() -> None:
    fake = Answers(answer(pictures(*[SQUIRREL] * BATCH)), answer(pictures(SQUIRREL)))
    # The second call's picture is numbered as its word is, which this one isn't, so it's asked for again.
    fake.answers.append(answer({"pictures": [{"number": BATCH + 1, "picture": SQUIRREL}]}))
    assert drawn(fake, *[WORD] * (BATCH + 1)) == [SQUIRREL] * (BATCH + 1)
    assert len(fake.calls) == 3


def test_no_words_ask_for_nothing() -> None:
    fake = Answers()
    assert finish(claude_pictures(fake)("pl", [])) == ([], None)  # type: ignore[arg-type]


@pytest.mark.parametrize("model", ["claude-sonnet-5-5", "claude-haiku-5-5"])
def test_a_drawing_by_an_older_model_isnt_kept(model: str) -> None:
    fake = Answers(answer(pictures(SQUIRREL), model), answer(pictures(SQUIRREL), model))
    assert drawn(fake, WORD) == [""]


def test_a_failed_call_leaves_the_words_without_pictures() -> None:
    fake = Answers(anthropic.APIConnectionError(request=httpx2.Request("POST", "https://x.test")))
    got, cost = finish(claude_pictures(fake)("pl", [WORD, OTHER]))  # type: ignore[arg-type]
    assert (got, cost) == (["", ""], None)
    assert len(fake.calls) == 1
