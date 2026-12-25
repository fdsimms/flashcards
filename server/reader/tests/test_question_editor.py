"""The editor's pass over a text's questions (question_editor.py): what it's shown, how its answer is
read, and that a correction is checked as a new question is."""

import asyncio
import json
from datetime import timedelta
from typing import Any

import pytest
from test_comprehension import LEXICON, LINES, NOW, Checker, Writer, about, engine_with, raw
from test_comprehension import stored_text as stored
from test_generator import FakeClient, finish, response

from franki_reader import store
from franki_reader.comprehension import Question, check
from franki_reader.editor import EDIT_MODEL, EditFailed
from franki_reader.generator import Usage
from franki_reader.languages import LANGUAGES
from franki_reader.question_editor import (
    QuestionEdit,
    apply,
    claude_edit_questions,
    read,
    request_message,
    system_prompt,
)


def question(**changes: Any) -> Question:
    q = check(raw(**changes), LINES, LEXICON, "nb")
    assert q is not None
    return q


def edit(n: int = 1, **changes: Any) -> QuestionEdit:
    new = raw(**changes)
    choices = tuple((c["text"], c["english"]) for c in new["choices"])
    return QuestionEdit(
        n, "stiff", question=new["question"], english=new["english"], choices=choices
    )


def test_a_correction_replaces_its_question_and_leaves_the_others() -> None:
    other = check(about(1), LINES, LEXICON, "nb")
    assert other is not None
    after = apply((question(), other), [edit(question="Hva vil Kari?")], LINES, LEXICON, "nb")
    assert after[0].question == "Hva vil Kari?" and after[0].line == 1 and after[0].answer == 0
    assert after[1] == other


def test_a_question_past_correcting_is_dropped_and_so_is_a_correction_the_code_refuses() -> None:
    qs = (question(),)
    assert apply(qs, [QuestionEdit(1, "no reason", drop=True)], LINES, LEXICON, "nb") == ()
    outside = [*raw()["choices"][:3], {"text": "Te", "english": "Tea"}]
    assert apply(qs, [edit(choices=outside)], LINES, LEXICON, "nb") == ()
    # An edit to a question there isn't changes nothing.
    assert apply(qs, [edit(7, question="Hva vil Kari?")], LINES, LEXICON, "nb") == qs


def test_the_right_word_may_be_one_more_the_learner_lacks() -> None:
    two = "Hva vil Kari ha i tekoppen og frokostblandingskålen?"
    assert check(raw(question=two), LINES, LEXICON, "nb") is None
    assert apply((question(),), [edit(question=two)], LINES, LEXICON, "nb")[0].question == two
    three = "Hva vil Kari ha i tekoppen, frokostblandingskålen og sukkerskålen?"
    assert apply((question(),), [edit(question=three)], LINES, LEXICON, "nb") == ()


def test_the_editor_sees_the_text_and_which_choice_is_right() -> None:
    message = request_message("nb", LINES, (question(answer=0),))
    assert "2. Kari vil ha kaffe.\n   Kari wants coffee." in message
    assert "1. (line 2) Hva vil Kari ha? (What does Kari want?)" in message
    assert "1. Kaffe (Coffee) [right]" in message and message.count("[right]") == 1


@pytest.mark.parametrize("language", list(LANGUAGES))
def test_every_language_has_its_instructions(language: Any) -> None:
    prompt = system_prompt(language)
    assert LANGUAGES[language].name in prompt and "{" not in prompt
    assert ("no spaces between words" in prompt) == (not LANGUAGES[language].spaced)


def test_an_answer_is_read_field_by_field() -> None:
    good = {"n": 1, "problem": "stiff", "drop": False, **raw()}
    dropped = {"n": 2, "problem": "no reason", "drop": True, "question": "", "choices": []}
    half = {**good, "choices": good["choices"][:2]}
    answer = {"changes": [good, dropped, half, {**good, "question": " "}, {**good, "n": "1"}, 3]}
    assert read(answer) == (edit(), QuestionEdit(2, "no reason", drop=True))
    assert read({"changes": []}) == ()
    wrong: tuple[object, ...] = ([], {}, {"changes": None})
    for bad in wrong:
        with pytest.raises(EditFailed):
            read(bad)


def test_claude_is_asked_once_by_the_editing_model() -> None:
    client = FakeClient(response("end_turn", json.dumps({"changes": []})))
    ask = claude_edit_questions(client)  # type: ignore[arg-type]
    edits, used = finish(ask("nb", LINES, (question(),)))
    assert edits == () and used.output_tokens == 900
    (call,) = client.calls
    assert call["model"] == EDIT_MODEL
    broken = claude_edit_questions(FakeClient(response("end_turn", "[]")))  # type: ignore[arg-type]
    with pytest.raises(EditFailed) as failed:
        finish(broken("nb", LINES, (question(),)))
    assert failed.value.usage.output_tokens == 900


class Editor:
    def __init__(self, *edits: QuestionEdit, fail: bool = False) -> None:
        self.edits, self.fail = edits, fail

    async def __call__(self, language: str, lines: Any, questions: Any) -> Any:
        used = Usage(500_000, 0, 0, 0)  # $1
        if self.fail:
            raise EditFailed("cut off", used)
        return self.edits, used


def filled(editor: Editor, checker: Checker) -> tuple[store.StoredText, Any]:
    engine = engine_with(Writer([raw(), about(1), about(3)]), checker)
    engine.edit_questions = editor
    text = stored(engine.conn)
    asyncio.run(engine.fill_questions(text))
    again = store.get_text(engine.conn, text.id)
    assert again is not None
    return again, store.question_spending(engine.conn, NOW - timedelta(days=1))


def test_questions_are_edited_before_they_are_answered_and_paid_for_together() -> None:
    checker = Checker()
    text, spent = filled(
        Editor(edit(question="Hva vil Kari?"), QuestionEdit(2, "wrong", drop=True)), checker
    )
    assert [q.question for q in text.questions] == ["Hva vil Kari?", "Hva vil Kari ha?"]
    assert checker.asked[0] == text.questions
    assert spent == {"nb": (1, 4.0)}  # writing, editing and answering


def test_a_failed_edit_leaves_the_questions_as_written_and_is_paid_for() -> None:
    text, spent = filled(Editor(fail=True), Checker())
    assert [q.line for q in text.questions] == [1, 0, 2]
    assert spent == {"nb": (1, 4.0)}
