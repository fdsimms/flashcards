"""Speaking about yourself in the MCP (speaker.py): the note for a language and a choice."""

from franki_mcp.speaker import speaker_note


def test_a_language_is_found_by_its_code_or_its_name_and_only_gendered_ones_say_anything():
    assert speaker_note("pl", "feminine") == speaker_note("Polish", "feminine")
    assert "feminine forms" in speaker_note("es", "feminine") and "masculine forms" in speaker_note("ru", "masculine")
    assert "no form that changes" in speaker_note("el", None)
    assert speaker_note("de", "masculine") == speaker_note("japanese", None) == speaker_note("", None) == ""


def test_thai_is_a_mans_until_a_choice_is_made():
    assert "ผม" in speaker_note("th", None) and "ผม" in speaker_note("th", "masculine")
    assert "ดิฉัน" in speaker_note("thai", "feminine")
