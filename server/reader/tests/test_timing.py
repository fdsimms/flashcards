from typing import Any

from franki_speech import WordMark

from franki_reader.timing import MAX_SHARED_MS, add_heard_times, add_times, word_times
from franki_reader.video import Cue


def test_each_word_takes_the_time_azure_spoke_it() -> None:
    pieces = ["ตอน", "นั้น", " ", "มี", "เรือ"]
    marks = [
        WordMark("ตอน", 50, 300),
        WordMark("นั้น", 300, 520),
        WordMark("มี", 740, 900),
        WordMark("เรือ", 900, 1200),
    ]
    assert word_times(pieces, marks) == [(50, 300), (300, 520), None, (740, 900), (900, 1200)]


def test_two_words_azure_spoke_as_one_share_its_time_by_letters() -> None:
    assert word_times(
        ["มา", "ที่", "ชาย", "หาด"],
        [
            WordMark("มา", 0, 200),
            WordMark("ที่", 200, 350),
            WordMark("ชายหาด", 350, 950),
        ],
    ) == [(0, 200), (200, 350), (350, 650), (650, 950)]


def test_a_run_between_spaces_lights_one_word_at_a_time() -> None:
    # Azure reports Thai's runs between spaces as one word each. Vowel and tone marks written
    # above and below don't count: ต้น is 2 letters, กำลัง 4 and ร้องไห้ 5, of 11.
    assert word_times(
        ["ต้น", "กำลัง", "ร้องไห้", " ", "มะลิ"],
        [WordMark("ต้นกำลังร้องไห้", 0, 1100), WordMark("มะลิ", 1300, 1600)],
    ) == [(0, 200), (200, 600), (600, 1100), None, (1300, 1600)]


def test_a_word_partly_in_two_of_azures_takes_its_share_of_each() -> None:
    assert word_times(
        ["ไป", "ชายหาด", "สวย"],
        [WordMark("ไปชาย", 0, 500), WordMark("หาดสวย", 500, 1100)],
    ) == [(0, 200), (200, 800), (800, 1100)]


def test_a_word_azure_split_runs_from_its_first_part_to_its_last() -> None:
    assert word_times(
        ["ชายหาด", "สวย"],
        [
            WordMark("ชาย", 0, 300),
            WordMark("หาด", 300, 600),
            WordMark("สวย", 600, 900),
        ],
    ) == [(0, 600), (600, 900)]


def test_a_word_that_cant_be_found_is_skipped_and_the_rest_keep_their_times() -> None:
    # A number Azure read out, or a word it reported spelled otherwise.
    assert word_times(
        ["ราคา", "50", "บาท"],
        [
            WordMark("ราคา", 0, 300),
            WordMark("ห้าสิบ", 300, 700),
            WordMark("บาท", 700, 900),
        ],
    ) == [(0, 300), None, (700, 900)]


def test_a_respelling_is_found_as_the_line_spells_it() -> None:
    assert word_times(
        ["มะม่วง", "ราคา"],
        [
            WordMark("มาม่วง", 0, 500),
            WordMark("ราคา", 500, 900),
        ],
    ) == [(0, 500), (500, 900)]


def test_a_word_used_twice_takes_each_time_in_turn() -> None:
    assert word_times(
        ["ไป", "ไหน", " ", "ไป", "ตลาด"],
        [
            WordMark("ไป", 0, 100),
            WordMark("ไหน", 100, 300),
            WordMark("ไป", 500, 600),
            WordMark("ตลาด", 600, 900),
        ],
    ) == [(0, 100), (100, 300), None, (500, 600), (600, 900)]


def test_punctuation_and_spaces_have_no_time_in_a_spaced_language() -> None:
    pieces = ["¿", "Qué", " ", "quieres", " ", "tomar", "?"]
    marks = [WordMark("Qué", 100, 300), WordMark("quieres", 300, 700), WordMark("tomar", 700, 1000)]
    assert word_times(pieces, marks) == [
        None,
        (100, 300),
        None,
        (300, 700),
        None,
        (700, 1000),
        None,
    ]


def test_text_in_another_unicode_form_still_matches() -> None:
    decomposed = "que\u0301"  # é as e plus a combining accent
    assert word_times(["¿", "Qué", "?"], [WordMark(decomposed.capitalize(), 0, 400)]) == [
        None,
        (0, 400),
        None,
    ]


def word(text: str, status: str | None) -> dict[str, Any]:
    return {"text": text, "status": status}


def test_add_times_gives_words_their_time_and_leaves_punctuation_and_untimed_lines_alone() -> None:
    words = [word("Hola", "known"), word(",", None), word(" ", None), word("Ana", "name")]
    add_times(words, [WordMark("Hola", 0, 300), WordMark("Ana", 450, 800)])
    assert [w.get("time") for w in words] == [[0, 300], None, None, [450, 800]]

    untimed = [word("Hola", "known")]
    add_times(untimed, None)
    add_times(untimed, [])
    assert "time" not in untimed[0]


def test_a_word_isnt_looked_for_far_along_the_text() -> None:
    # "nie" was heard where the text has nothing, and is in it again much later.
    pieces = ["tak", *["dobrze"] * 60, "nie"]
    marks = [WordMark("tak", 0, 100), WordMark("nie", 100, 200)]
    marks += [WordMark("dobrze", 200 + i * 100, 300 + i * 100) for i in range(60)]
    times = word_times(pieces, marks)
    assert times[1] == (200, 300) and times[60] == (6100, 6200) and times[61] is None


def rendered(*words: str) -> dict[str, Any]:
    return {"words": [{"text": w, "status": None if w in (" ", ",") else "known"} for w in words]}


def timed(line: dict[str, Any]) -> list[list[int] | None]:
    return [w.get("time") for w in line["words"]]


def test_an_episodes_words_are_timed_from_the_start_of_their_line() -> None:
    lines = [rendered("คน", "ไทย", " ", "เยอะ"), rendered("ไป", "เที่ยว")]
    heard = [
        Cue(200, 500, "คน"),
        Cue(500, 900, "ไทย"),
        Cue(910, 1400, "เยอะ"),
        # Azure heard one word where the line has two.
        Cue(2900, 3400, "ไปเที่ยว"),
    ]
    add_heard_times(lines, [(200, 1400), (2900, 3400)], heard)
    assert timed(lines[0]) == [[0, 300], [300, 700], None, [710, 1200]]
    assert timed(lines[1]) == [[0, 167], [167, 500]]


def test_a_few_words_heard_together_share_their_time_even_across_two_lines() -> None:
    # A transcript made before each word's time was kept: a group of words, and the line cut inside it.
    lines = [rendered("aa", " ", "bb"), rendered("cc", ",", " ", "dd")]
    add_heard_times(lines, [(1000, 1900), (1950, 3000)], [Cue(1000, 3000, "aa bb cc, dd")])
    assert timed(lines[0]) == [[0, 500], None, [500, 1000]]
    # A little before its line, which was worked out from every character, commas and spaces too.
    assert timed(lines[1]) == [[50, 550], None, None, [550, 1050]]


def test_a_line_with_a_word_of_no_known_time_has_none() -> None:
    lines = [rendered("aa", " ", "bb"), rendered("cc")]
    add_heard_times(lines, [(0, 1000), (1000, 1500)], [Cue(0, 400, "aa"), Cue(1000, 1500, "cc")])
    assert timed(lines[0]) == [None, None, None] and timed(lines[1]) == [[0, 500]]
    bare = [rendered("aa")]
    add_heard_times(bare, [(0, 1000)], [])
    assert timed(bare[0]) == [None]


def test_a_line_in_a_phrase_too_long_to_share_out_has_none() -> None:
    long = MAX_SHARED_MS + 1
    lines = [rendered("aa", " ", "bb"), rendered("cc"), rendered("dd")]
    heard = [Cue(0, long, "aa bb cc"), Cue(long, long + 400, "dd")]
    add_heard_times(lines, [(0, 3000), (3000, long), (long, long + 400)], heard)
    assert [timed(line) for line in lines] == [[None, None, None], [None], [[0, 400]]]
