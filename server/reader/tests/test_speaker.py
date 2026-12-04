"""Speaking about yourself (speaker.py): which forms a prompt asks for, from the request's speaker."""

from franki_reader import drills, journal, production, sentences, situations
from franki_reader.grammar import POINTS
from franki_reader.speaker import either_speaker, judge_note, learner_of, rule, says_note


def test_the_speaker_wins_and_an_older_apps_particle_counts_for_thai_only() -> None:
    assert learner_of("pl", "feminine", None) == "female"
    assert learner_of("th", "masculine", "kha") == "male"
    assert learner_of("th", None, "kha") == "female"
    assert learner_of("th", None, "khrap") == "male"
    assert learner_of("th", None, None) is None
    assert learner_of("ru", None, "kha") is None


def test_a_rule_names_the_forms_or_asks_for_none_that_change() -> None:
    assert "feminine forms" in rule("pl", "female") and "addresses a woman" in rule("pl", "female")
    assert "masculine forms" in rule("es", "male")
    assert "no form that changes" in rule("ru", None)
    # A language whose forms don't change has none, and Thai says it its own way.
    assert rule("de", "female") == rule("ja", None) == rule("th", "male") == ""


def test_says_note_gives_thai_its_own_sentence_and_a_man_until_a_choice() -> None:
    assert says_note("th", None, "MAN", "WOMAN") == "MAN"
    assert says_note("th", "female", "MAN", "WOMAN") == "WOMAN"
    assert says_note("pl", "female", "MAN", "WOMAN") == f" {rule('pl', 'female')}"
    assert says_note("de", "female", "MAN", "WOMAN") == ""


def test_a_check_judges_by_the_learners_forms_only_once_they_are_known() -> None:
    assert "feminine forms" in judge_note("pl", "female")
    assert "never change a form that fits" in judge_note("pl", "female")
    assert "ค่ะ" in judge_note("th", "female") and "ผม and ครับ are not" in judge_note("th", "female")
    # Not known, a form of either is right; a language whose forms don't change has nothing to say.
    assert judge_note("pl", None) == judge_note("th", None) == judge_note("de", "male") == ""


def test_production_and_the_journal_send_it_with_the_writing() -> None:
    asked = production.AttemptRequest(
        "pl", "translate", "Byłam zmęczona.", english="I was tired.", learner="female"
    )
    assert judge_note("pl", "female") in production.attempt_message(asked)
    anyone = production.AttemptRequest("pl", "translate", "Byłam zmęczona.", english="I was tired.")
    assert "forms" not in production.attempt_message(anyone)
    entry = journal.CheckRequest("pl", "Wczoraj byłem w sklepie.", learner="male")
    assert judge_note("pl", "male") in journal.message(entry)
    assert "forms" not in journal.message(journal.CheckRequest("pl", "Wczoraj byłem w sklepie."))
    # The cached system prompts stay the same for everyone.
    assert "masculine" not in production.TRANSLATE_SYSTEM + journal._system("pl")


def test_stock_written_ahead_is_right_for_either_speaker() -> None:
    assert either_speaker("pl") in sentences.request_message("pl", [])
    assert either_speaker("th") in sentences.request_message("th", [])
    assert "man or a woman" not in sentences.request_message("de", [])
    assert either_speaker("es") in drills.request_message("es", POINTS["es.preterite"], 3)
    assert "man or a woman" not in drills.request_message("ja", POINTS["ja.te_iru"], 3)


def test_situations_feedback_judges_the_learners_forms_once_known() -> None:
    def system(language: str, learner: str | None) -> str:
        return situations.feedback_system(
            situations.Conversation(language, "a café", None, (), learner=learner)  # type: ignore[arg-type]
        )

    assert judge_note("pl", "female") in system("pl", "female")
    assert "feminine" not in system("pl", None)
    # Thai keeps its own sentence, a man's until a choice is made.
    assert "The learner is a man" in system("th", None)
    assert "The learner is a woman" in system("th", "female")
