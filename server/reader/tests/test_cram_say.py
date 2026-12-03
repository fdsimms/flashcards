from franki_reader.cram_say import MAX_QUESTION, Turn, ask_message, clean_question


def test_the_question_is_one_short_line_without_quotes() -> None:
    assert clean_question('  "What was   the hill like?"\n') == "What was the hill like?"
    assert clean_question("   ") == ""
    assert clean_question("x" * (MAX_QUESTION + 1)) == ""


def test_the_chat_so_far_is_what_the_next_question_is_asked_from() -> None:
    assert "Open with the first question" in ask_message("The 5k", ())
    text = ask_message("The 5k", (Turn("claude", "How did it go?"), Turn("you", "Well.")))
    assert "Friend: How did it go?" in text and "Learner: Well." in text
    assert "What the lesson is for: The 5k" in text


def test_a_long_reply_keeps_its_question() -> None:
    long = "That sounds like a big change for the whole team, with a lot to get used to. " * 3
    assert clean_question(long + "What has been hardest so far?") == "What has been hardest so far?"
    assert clean_question("x" * (MAX_QUESTION + 1) + " no question mark here") == ""
