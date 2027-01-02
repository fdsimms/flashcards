import re
from pathlib import Path

from franki_speech import icons
from franki_speech.drawing_guide import EXAMPLES, how_to_draw
from franki_speech.icons import (
    drawing_names,
    drawing_of,
    is_drawing,
    may_draw,
    named,
    normalize_name,
    similar_names,
    unnamed,
)


def test_an_icon_may_hold_a_few_drawings_each_named_or_written() -> None:
    horse, cat = icons.drawing_of("horse"), icons.drawing_of("cat")
    assert horse and cat
    both = f"{horse};{cat}"
    assert icons.is_icon(both) and not icons.is_drawing(both)
    assert not icons.is_icon(";".join([horse] * 5)) and not icons.is_icon(f"{horse};")
    assert icons.named(both) == "drawing:horse; drawing:cat"
    assert icons.unnamed("drawing:horse; drawing:cat") == both


def test_the_name_is_read_as_the_set_spells_it() -> None:
    assert normalize_name("  Drawing:Frying Pan ") == "frying-pan"
    assert drawing_of("drawing:Frying_Pan") == drawing_of("frying-pan")


def test_only_the_models_the_owner_allowed_may_draw() -> None:
    assert may_draw("claude-sonnet-5-6") and may_draw("claude-opus-5-6-20261201")
    for older in (
        "claude-sonnet-5-5",
        "claude-sonnet-5",
        "claude-haiku-5-5",
        "claude-opus-5-5",
        "",
    ):
        assert not may_draw(older), older


def test_what_is_a_drawing_here_is_what_the_app_draws() -> None:
    app = (Path(__file__).resolve().parents[3] / "src" / "core" / "noteIcon.ts").read_text()
    assert f"MAX_SHAPES = {icons.MAX_SHAPES};" in app
    assert f"MAX_SHAPES_LENGTH = {icons.MAX_SHAPES_LENGTH};" in app
    assert f"MAX_PICTURES = {icons.MAX_PICTURES};" in app
    assert f"PICTURE_BREAK = '{icons.PICTURE_BREAK}';" in app
    shape = re.search(r"const SHAPE = /\^(.*)\$/;", app)
    assert shape and shape.group(1) == icons._SHAPE.pattern


def test_a_drawing_is_paint_and_path_data_and_nothing_else() -> None:
    assert is_drawing("#dd4b3e~2.4 M1,1H9Z|#fff M1,1H9Z | ~3 M0,0L4,4|~3.2#fff M0,0L4,4")
    for bad in (
        "",
        "umbrella",
        "\U0001f434",
        "M3 12h18|M12 3v18",
        '<path d="M0 0"/>',
        "#dd4b3e22 M0,0",
        "#dd4b3e",
        "#dd4b3e m0,0",
        "red M0,0",
        "#DD4B3E M0,0",
        "#dd4b3e M0,0|M1,1",
        '#dd4b3e M0,0" onload="x',
        "#dd4b3e~2.4 M0,0||#fff M0,0",
    ):
        assert not is_drawing(bad), bad
    assert not is_drawing("|".join(["#fff M0,0"] * (icons.MAX_SHAPES + 1)))
    assert not is_drawing("#fff M0,0" + " 1" * icons.MAX_SHAPES_LENGTH)


def test_a_drawing_is_looked_up_by_its_name_and_read_back_as_it() -> None:
    horse = drawing_of("drawing:horse")
    assert horse and is_drawing(horse) and drawing_of(" Drawing:Horse ") == horse
    assert drawing_of("drawing:Frying Pan") == drawing_of("frying-pan") is not None
    assert named(horse) == "drawing:horse"
    assert named("\U0001f434") == "\U0001f434"
    assert unnamed("drawing:horse") == horse
    for as_is in ("horse", "drawing:unicorn", horse, "\U0001f434", ""):
        assert unnamed(as_is) == as_is
    assert drawing_of("drawing:unicorn") is None and drawing_of("") is None
    assert all(is_drawing(d) for d in icons._drawings().values())
    assert drawing_names() == sorted(icons._drawings()) and "horse" in drawing_names()
    # Two names for one drawing would be read back as only one of them.
    assert len(icons._drawing_names()) == len(icons._drawings())


def test_the_guide_to_drawing_shows_drawings_that_are_right() -> None:
    guide = how_to_draw()
    for name in EXAMPLES:
        drawing = drawing_of(name)
        assert drawing and f"{name}: {drawing}" in guide
    assert (
        f"{icons.MAX_SHAPES} shapes" in guide and f"{icons.MAX_SHAPES_LENGTH:,} characters" in guide
    )


def test_similar_names_point_at_what_to_try() -> None:
    assert similar_names("") == [] and similar_names("drawing:") == []
    assert similar_names("drawing:pan") == ["frying-pan"]
    assert similar_names("drawing:sock")[0] == "socks"
    assert similar_names("drawing:to-hang-laundry") == ["to-hang-up"]
    assert similar_names("drawing:to-vacuum") == ["vacuum-cleaner"]
