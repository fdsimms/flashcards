"""Grammar points: finding them, asking for them, sending drafts back over them, and showing them."""

import asyncio
import json
import random
import re
from datetime import datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from scripted import ENTRIES

from franki_reader import store
from franki_reader.app import create_app
from franki_reader.difficulty import after_reading
from franki_reader.engine import Engine
from franki_reader.generator import Line, TextRequest, Usage, generate, request_message
from franki_reader.grammar import (
    _FINDERS,
    CATALOG,
    POINTS,
    _load,
    next_to_learn,
    points_for,
    points_in,
    words,
)
from franki_reader.languages import Code
from franki_reader.lexicon import lexicon_from
from franki_reader.reader import render
from franki_reader.store import StoredText

ES = lexicon_from([], "es")
TH = lexicon_from(ENTRIES)
NOW = datetime(2026, 10, 26, 9, 0)


def found(text: str, lexicon: Any = ES) -> dict[str, list[str]]:
    ws = words(text, lexicon)
    joiner = " " if lexicon.spaced else ""
    language: Code = "es" if lexicon.spaced else "th"
    out = {}
    for p in points_for(language):
        if spans := p.find(ws):
            out[p.id] = [joiner.join(ws[a:b]) for a, b in spans]
    return out


# ==== Finding Spanish tenses ====


@pytest.mark.parametrize(
    ("text", "point", "matches"),
    [
        (
            "Ayer hablé con Ana y comió conmigo; fueron al cine.",
            "es.preterite",
            ["hablé", "comió", "fueron"],
        ),
        ("Busqué el libro y llegué tarde.", "es.preterite", ["busqué", "llegué"]),
        (
            "Cuando era niño, hablaba mucho y comía poco.",
            "es.imperfect",
            ["era", "hablaba", "comía"],
        ),
        ("He hablado con él. Ya ha comido.", "es.present_perfect", ["he hablado", "ha comido"]),
        ("Había comido antes.", "es.pluperfect", ["había comido"]),
        (
            "Mañana hablaré con ella, tendrá tiempo e iremos.",
            "es.future",
            ["hablaré", "tendrá", "iremos"],
        ),
        ("Yo hablaría con ella. Tendríamos tiempo.", "es.conditional", ["hablaría", "tendríamos"]),
        (
            "Estoy hablando; están diciéndote algo.",
            "es.progressive",
            ["estoy hablando", "están diciéndote"],
        ),
        (
            "Quiero que hables con ella. Ojalá llueva.",
            "es.present_subjunctive",
            ["hables", "llueva"],
        ),
        (
            "Si tuviera tiempo, quería que vinieras.",
            "es.imperfect_subjunctive",
            ["tuviera", "vinieras"],
        ),
    ],
)
def test_each_spanish_point_is_found(text: str, point: str, matches: list[str]) -> None:
    assert found(text)[point] == matches


@pytest.mark.parametrize(
    ("text", "point", "matches"),
    [
        ("Soy de México y Ana es maestra.", "es.ser", ["soy", "es"]),
        ("Hablo español y ella vive aquí.", "es.present", ["hablo", "vive"]),
        ("Disculpe, ¿usted habla inglés?", "es.usted", ["usted"]),
        ("El perro y una casa.", "es.articles", ["el", "una"]),
        ("Mi hermano vive en tu casa.", "es.possessive", ["mi", "tu"]),
        ("Tengo mucho trabajo.", "es.tener", ["tengo"]),
        ("Me gustan los tacos.", "es.gustar", ["me gustan"]),
        ("No quiero pagar.", "es.no", ["no"]),
        ("Dos tacos y las papas.", "es.plural", ["dos tacos", "las papas"]),
        ("Aquí hay un mercado.", "es.hay", ["hay"]),
        ("La llave está en la mesa.", "es.estar", ["está en"]),
        ("Es una mesa nueva y grande.", "es.adjectives", ["nueva", "grande"]),
        ("Voy al museo del centro.", "es.al_del", ["al", "del"]),
        ("Creo que voy a nadar.", "es.creo_que", ["creo que"]),
        ("Llamo a mi amiga.", "es.personal_a", ["llamo a"]),
        ("Me llevo este vestido.", "es.demonstratives", ["este"]),
        ("¿La falda? No la tengo. Quiero comprarlo.", "es.lo_la", ["la", "comprarlo"]),
        ("Hoy hace mucho calor.", "es.hace", ["hace mucho calor"]),
        ("Tengo mucho frío.", "es.tener_frio", ["tengo mucho frío"]),
        ("Me quedo aquí y quiero acostarme.", "es.reflexive", ["me quedo", "acostarme"]),
        (
            "Espera, no fumes, llámame y cómpralo.",
            "es.imperative",
            ["espera", "fumes", "llámame", "cómpralo"],
        ),
        ("Aquí se puede comer. Hay que pagar.", "es.se_puede", ["se puede", "hay que"]),
        ("Gracias por la ayuda. Ahorro para viajar.", "es.por_para", ["por", "para"]),
        ("Es el más famoso.", "es.superlative", ["el más"]),
        ("Me duele la cabeza.", "es.duele", ["duele"]),
        ("El hombre que vive aquí.", "es.relative", ["que"]),
        ("Está muy cansada.", "es.estar_feeling", ["está muy cansada"]),
        ("Me quedo porque llueve.", "es.porque", ["porque"]),
        ("Es más alto que yo.", "es.comparative", ["más", "que"]),
        ("Si llueve, me quedo.", "es.si", ["si"]),
    ],
)
def test_each_point_of_the_spanish_course_is_found(
    text: str, point: str, matches: list[str]
) -> None:
    assert found(text)[point] == matches


@pytest.mark.parametrize(
    ("text", "point"),
    [
        ("Tengo que estudiar.", "es.tener"),  # have to
        ("Tengo frío.", "es.tener"),  # I'm cold
        ("Hay que pagar.", "es.hay"),  # you have to
        ("La tengo aquí.", "es.articles"),  # her, not the
        ("La casa es de Ana.", "es.lo_la"),  # the, not her
        ("Seis y tres más.", "es.plural"),
        ("Tengo mucho frío.", "es.adjectives"),
        ("Empiezo a comer.", "es.personal_a"),
        ("Hace dos años.", "es.hace"),  # two years ago
        ("Te veo mañana.", "es.reflexive"),
        ("Él espera el autobús.", "es.imperative"),
        ("No comes carne.", "es.imperative"),
        ("Quiero que no fumes.", "es.imperative"),
        ("Disculpe, no fumes.", "es.present_subjunctive"),
        ("Está cansado.", "es.estar"),
        ("Quiero más café.", "es.comparative"),
        ("Creo que es Ana.", "es.relative"),
        ("¿Por qué estás triste?", "es.porque"),
        ("Por favor.", "es.por_para"),
        ("Sí, quiero.", "es.si"),
        ("Hablamos mañana.", "es.present"),  # also "we spoke"
    ],
)
def test_a_spanish_word_with_another_job_is_left_alone(text: str, point: str) -> None:
    assert point not in found(text)


def test_forms_shared_with_another_tense_count_as_neither() -> None:
    # hablamos is "we speak" and "we spoke".
    assert found("Hablamos mañana.") == {}


def test_look_alikes_are_left_alone() -> None:
    # había alone is "there was" (imperfect), not part of a pluperfect; fuera is "outside";
    # comida is a noun; vino is "wine".
    result = found("Había una casa. Está fuera. Es la comida. Quiero vino.")
    assert result["es.imperfect"] == ["había"]
    tenses = {"es.preterite", "es.pluperfect", "es.imperfect_subjunctive"}
    assert not tenses & result.keys()


def test_nouns_that_end_like_a_participle_or_a_gerund_are_left_alone() -> None:
    # ruido and pescado are nouns; blando only ends in -ando.
    assert "es.pluperfect" not in found("Había ruido en la calle. Había pescado en el mercado.")
    assert "es.present_perfect" not in found("Ella ha vestido bonito.")
    assert "es.progressive" not in found("El café está blando.")


def test_the_preterite_and_the_future_are_not_also_a_subjunctive() -> None:
    # hablaste and hablaremos end like a present subjunctive's -e and -emos.
    assert found("Ayer hablaste con ella.") == {"es.preterite": ["hablaste"]}
    assert found("Mañana hablaremos y hablaréis.") == {"es.future": ["hablaremos", "hablaréis"]}


def test_a_pluperfects_haber_is_not_also_imperfect() -> None:
    assert "es.imperfect" not in found("Había comido.")


# ==== Finding Thai points ====


@pytest.mark.parametrize(
    ("text", "point"),
    [
        ("ฉันเคยไปเชียงใหม่", "th.ever"),
        ("เขากำลังกินข้าว", "th.ongoing"),
        ("พรุ่งนี้จะไปตลาด", "th.future"),
        ("กินข้าวแล้ว", "th.already"),
        ("ต้องไปทำงาน", "th.must"),
        ("อันนี้แพงกว่า", "th.comparison"),
        ("ร้านนี้ดีที่สุด", "th.superlative"),
        ("ถ้าฝนตกไม่ไป", "th.if"),
        ("เพราะว่าเหนื่อย", "th.because"),
        ("ไปไหม", "th.yes_no"),
        ("ไปหรือเปล่า", "th.yes_no"),
        ("ขอบคุณครับ", "th.particles"),
        ("เท่าไหร่คะ", "th.particles"),
        ("ขอบคุณค่ะ", "th.particles"),
        ("ไปนะ", "th.particles"),
        ("แมวอยู่ใต้เตียง", "th.location"),
        ("ร้านอยู่ข้างโรงแรม", "th.beside"),
        ("เขาอยู่หลังบ้าน", "th.beside"),
    ],
)
def test_each_thai_point_is_found(text: str, point: str) -> None:
    assert point in found(text, TH)


def test_beside_is_not_also_the_first_place_words() -> None:
    assert "th.location" not in found("ร้านอยู่ข้างโรงแรม", TH)
    assert "th.beside" not in found("แมวอยู่ใต้เตียง", TH)


def test_want_is_not_must() -> None:
    assert found("ฉันต้องการน้ำ", TH) == {}


@pytest.mark.parametrize(
    ("words", "point"),
    [
        (["แล้วแต่", "คุณ"], "th.already"),  # it depends
        (["แล้วก็", "ไป", "กินข้าว"], "th.already"),  # and then
        (["แล้ว", "คุณ", "ล่ะ"], "th.already"),  # a line opening with แล้ว: and you?
        (["ของ", "ต้องห้าม"], "th.must"),  # forbidden
        (["กำลังซื้อ", "สูง"], "th.ongoing"),  # buying power
        (["กว่า", "จะ", "ถึง", "บ้าน"], "th.comparison"),  # by the time
        (["เสียง", "เพราะ", "จัง"], "th.because"),  # a sweet voice
        (["เพลง", "นี้", "เพราะ", "มาก"], "th.because"),
    ],
)
def test_thai_words_that_mean_something_else_next_to_a_marker_are_left_alone(
    words: list[str], point: str
) -> None:
    from franki_reader.grammar import POINTS

    assert POINTS[point].find(words) == []
    # ...while the same markers still count where they carry the meaning.
    assert POINTS["th.already"].find(["กิน", "ข้าว", "แล้ว"]) == [(2, 3)]
    assert POINTS["th.because"].find(["ไม่", "ไป", "เพราะ", "ฝนตก"]) == [(2, 3)]


def test_every_point_has_a_name_and_a_note() -> None:
    assert len(points_for("es")) == 39 and len(points_for("th")) == 47
    assert all(
        p.name and p.note and p.example and p.id.startswith(p.language + ".")
        for p in POINTS.values()
    )


def test_the_points_a_line_uses_in_catalog_order() -> None:
    line = "Ayer|fuimos|al|mercado|y|*compramos*|fruta|porque|*había*|*llovido*"
    assert [p.id for p in points_in(line, ES, "es")] == [
        "es.preterite",
        "es.pluperfect",
        "es.al_del",
        "es.porque",
    ]
    assert points_in("Hoy|fruta|y|café", ES, "es") == []


def _catalog(tmp_path: Path, *points: dict[str, Any]) -> Path:
    path = tmp_path / "grammar_points.json"
    path.write_text(json.dumps({"points": list(points)}), encoding="utf-8")
    return path


def _point(pid: str, language: str = "es") -> dict[str, Any]:
    return {
        "id": pid,
        "language": language,
        "name": pid,
        "note": "a note",
        "example": "an example",
        "level": 1,
    }


def test_points_come_from_the_catalog_in_its_order(tmp_path: Path) -> None:
    def find(ws: list[str]) -> list[tuple[int, int]]:
        return []

    path = _catalog(tmp_path, _point("es.b"), {**_point("es.a"), "forms": ["preterite"]})
    points = _load(path, {"es.a": find, "es.b": find})
    assert [p.id for p in points] == ["es.b", "es.a"]
    assert points[1].find is find


@pytest.mark.parametrize(
    ("points", "finders", "problem"),
    [
        ([_point("es.a")], [], "es.a has no finder"),
        ([], ["es.a"], "es.a has a finder but isn't in the catalog"),
        ([_point("es.a"), _point("es.a")], ["es.a"], "es.a is listed twice"),
        ([_point("it.a", "it")], ["it.a"], "it.a is in it, which isn't a language here"),
        ([{**_point("es.a"), "level": None}], ["es.a"], "es.a has no level"),
    ],
)
def test_a_catalog_that_doesnt_match_the_finders_stops_the_server(
    tmp_path: Path, points: list[dict[str, Any]], finders: list[str], problem: str
) -> None:
    with pytest.raises(ValueError, match=re.escape(problem)):
        _load(_catalog(tmp_path, *points), {pid: lambda ws: [] for pid in finders})


def test_every_real_point_has_a_level_and_a_language_has_each_level_once() -> None:
    by_language: dict[str, list[int]] = {}
    for p in POINTS.values():
        by_language.setdefault(p.language, []).append(p.level)
    for language, levels in by_language.items():
        assert sorted(levels) == list(range(1, len(levels) + 1)), language


def test_the_next_point_to_learn_is_the_easiest_not_practiced_or_known() -> None:
    assert next_to_learn("es", {}).id == "es.ser"  # type: ignore[union-attr]
    choices = {
        "es.ser": "normal",
        "es.present": "practice",
        "es.usted": "avoid",
    }
    assert next_to_learn("es", choices).id == "es.usted"  # type: ignore[union-attr]
    everything = {p.id: "normal" for p in points_for("es")}
    assert next_to_learn("es", everything) is None


def test_the_real_catalog_has_a_finder_for_every_point() -> None:
    entries = json.loads(CATALOG.read_text(encoding="utf-8"))["points"]
    assert [e["id"] for e in entries] == list(POINTS)
    assert len(POINTS) == len(_FINDERS)


# ==== Asking for grammar and checking the draft ====


class Model:
    def __init__(self, *drafts: dict[str, Any]) -> None:
        self.drafts = list(drafts)
        self.sent: list[list[dict[str, Any]]] = []

    async def __call__(self, messages: Any) -> Any:
        self.sent.append(list(messages))
        return self.drafts.pop(0), [], Usage(1, 1, 0, 0)


def draft(*lines: str) -> dict[str, Any]:
    return {
        "title": "t",
        "roles": {"A": "A", "B": "B"},
        "genders": {"A": "male", "B": "female"},
        "lines": [{"speaker": "AB"[i % 2], "text": t, "english": "."} for i, t in enumerate(lines)],
        "glosses": [],
    }


PRETERITE = draft("Ayer|hablé|con|Ana.", "¿Y|qué|dijo?")
PRESENT = draft("Hoy|hablo|con|Ana.", "¿Y|qué|dice?")
PLUPERFECT_ONCE = draft("Ya|había|comido.", "¿Y|qué|dice?")
PLUPERFECT_TWICE = draft("Ya|había|comido.", "Yo|también|había|comido.")


def test_the_request_names_what_to_practice_and_avoid() -> None:
    message = request_message(
        TextRequest("food", language="es", practice=("es.pluperfect",), avoid=("es.preterite",))
    )
    assert "Grammar to practice" in message and "Pluperfect (Had done" in message
    assert "Grammar to avoid" in message and "Preterite (Finished past" in message


def test_the_request_names_known_points_to_work_in_and_unmarked_ones_to_keep_few() -> None:
    message = request_message(
        TextRequest("food", language="es", review=("es.future",), unset=("es.conditional",))
    )
    assert "work these in where they fit naturally" in message and "Future (Will do" in message
    assert "at most 2 times in the whole text" in message and "Conditional (Would do" in message


def test_more_than_two_uses_of_unmarked_grammar_go_back() -> None:
    three = draft("Yo|comería|y|hablaría.", "Ella|tendría|tiempo.")
    two = draft("Yo|comería|y|hablaría.", "Ella|tiene|tiempo.")
    model = Model(three, two)
    request = TextRequest("t", language="es", unset=("es.conditional", "es.future"))
    result = asyncio.run(generate(model, ES, request))
    assert result.passed and result.attempts == 2 and result.grammar_problems == 0
    assert (
        "Use grammar the learner may not know at most 2 times in all; this draft has: "
        "Conditional (comería, hablaría, tendría)." in model.sent[1][-1]["content"]
    )
    # Kept under the limit by rewriting, never by dropping a word the line needs (a Thai
    # promise lost its จะ that way).
    assert "never just take the word out of a line that needs it" in model.sent[1][-1]["content"]
    assert "never by leaving one out of a line that needs it" in request_message(request)


def test_the_allowance_for_unmarked_grammar_follows_the_request() -> None:
    three = draft("Yo|comería|y|hablaría.", "Ella|tendría|tiempo.")
    request = TextRequest("t", language="es", unset=("es.conditional",), unset_uses=3)
    assert "at most 3 times in the whole text" in request_message(request)
    assert asyncio.run(generate(Model(three), ES, request)).passed
    once = TextRequest("t", language="es", unset=("es.conditional",), unset_uses=1)
    assert "at most once in the whole text" in request_message(once)
    model = Model(three, draft("Yo|comería|mucho.", "Ella|tiene|tiempo."))
    assert asyncio.run(generate(model, ES, once)).attempts == 2
    assert "at most once in all" in model.sent[1][-1]["content"]


def test_an_avoided_tense_sends_the_draft_back_naming_the_words() -> None:
    model = Model(PRETERITE, PRESENT)
    result = asyncio.run(
        generate(model, ES, TextRequest("t", language="es", avoid=("es.preterite",)))
    )
    assert result.passed and result.attempts == 2 and result.grammar_problems == 0
    revision = model.sent[1][-1]["content"]
    assert "Don't use the Preterite; this draft has: hablé, dijo." in revision


def test_a_practiced_tense_used_once_goes_back() -> None:
    model = Model(PLUPERFECT_ONCE, PLUPERFECT_TWICE)
    request = TextRequest("t", language="es", practice=("es.pluperfect",))
    result = asyncio.run(generate(model, ES, request))
    assert result.passed and result.attempts == 2
    assert (
        "Use the Pluperfect at least 2 times; this draft uses it 1 time."
        in model.sent[1][-1]["content"]
    )


def test_the_closest_attempt_prefers_fewer_grammar_problems() -> None:
    # All three keep the preterite, so none passes; the one using it least is kept, though the
    # others have the same coverage.
    both = draft("Ayer|hablé|con|Ana|y|comió|conmigo.", "¿Y|qué|dijo?")
    model = Model(both, PRETERITE, both)
    request = TextRequest("t", language="es", avoid=("es.preterite",))
    result = asyncio.run(generate(model, ES, request))
    assert result.passed and result.grammar_problems == 2  # hablé, dijo; the others have 3
    assert result.lines[0].text == "Ayer|hablé|con|Ana."


# ==== The reader ====


def test_practiced_and_avoided_words_are_marked_in_the_reader() -> None:
    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "Ya|había|comido|y|después|hablé.", "."),),
        {},
        (),
        1.0,
        language="es",
        grammar={"practice": ["es.pluperfect"], "avoid": ["es.preterite"]},
    )
    out = render(text, ES, {})
    marked = {w["text"]: w["grammar"] for w in out["lines"][0]["words"] if w["grammar"]}
    assert marked == {"había": "es.pluperfect", "comido": "es.pluperfect", "hablé": "es.preterite"}
    assert [(g["id"], g["role"]) for g in out["grammar"]] == [
        ("es.pluperfect", "practice"),
        ("es.preterite", "avoid"),
    ]


def test_known_points_worked_in_and_unmarked_ones_that_turn_up_are_marked() -> None:
    text = StoredText(
        1,
        1,
        "t",
        (Line("A", "Yo|comía|y|mañana|hablaré.", "."),),
        {},
        (),
        1.0,
        language="es",
        grammar={"practice": [], "avoid": [], "review": ["es.imperfect", "es.pluperfect"]},
    )
    out = render(text, ES, {}, unset=("es.future", "es.conditional"))
    marked = {w["text"]: w["grammar"] for w in out["lines"][0]["words"] if w["grammar"]}
    assert marked == {"comía": "es.imperfect", "hablaré": "es.future"}
    # Only points a word uses are listed: the pluperfect and the conditional never came up.
    assert [(g["id"], g["role"]) for g in out["grammar"]] == [
        ("es.imperfect", "review"),
        ("es.future", "unset"),
    ]


def test_a_text_written_with_a_point_since_removed_still_renders() -> None:
    text = StoredText(
        1, 1, "t", (Line("A", "ฉัน", "."),), {}, (), 1.0, grammar={"practice": ["th.gone"]}
    )
    assert render(text, TH, {})["grammar"] == []


# ==== Choosing, through the API ====


def client(language: str = "es") -> tuple[TestClient, Engine]:
    conn = store.connect(":memory:")
    store.save_settings(conn, store.Settings(language=language))  # type: ignore[arg-type]
    engine = Engine(conn, None, None, lambda: NOW, random.Random(1))
    c = TestClient(create_app(engine, "p"))
    return c, engine


AUTH = {"Authorization": "Bearer p"}


def test_the_grammar_list_is_the_current_languages_and_starts_unset() -> None:
    c, _ = client("es")
    body = c.get("/api/grammar", headers=AUTH).json()
    assert body["max_practice"] == 2
    assert [p["id"] for p in body["points"]][:2] == ["es.preterite", "es.imperfect"]
    known = {p.id for p in points_for("es") if p.known}
    assert {p["state"] for p in body["points"] if p["id"] not in known} == {"unset"}
    assert body["points"][0]["seen"] == {"texts": 0, "uses": 0, "last": None}
    # Only what nearly every line has is known yet, so nothing else is worked in.
    assert set(body["least"]) <= known
    assert c.get("/api/grammar").status_code == 401


def test_the_grammar_dial_starts_at_two_and_suggests_the_easiest_point() -> None:
    c, _ = client("es")
    body = c.get("/api/grammar", headers=AUTH).json()
    assert body["stretch"] == {"uses": 2, "next": {"id": "es.preterite", "name": "Preterite"}}


def test_the_grammar_dial_is_saved_for_the_language_and_held_between_one_and_four() -> None:
    c, e = client("es")
    body = c.put("/api/grammar/stretch", json={"uses": 4}, headers=AUTH).json()
    assert body["stretch"]["uses"] == 4 and body["points"]
    assert store.load_difficulty(e.conn, "es").unset_uses == 4
    assert store.load_difficulty(e.conn, "th").unset_uses == 2  # another language's is its own
    for bad in (0, 5):
        assert c.put("/api/grammar/stretch", json={"uses": bad}, headers=AUTH).status_code == 422
    assert c.put("/api/grammar/stretch", json={"uses": 3}).status_code == 401


def test_the_next_texts_are_asked_for_the_dials_allowance_and_a_poor_check_leaves_it() -> None:
    c, e = client("es")
    c.put("/api/grammar/stretch", json={"uses": 3}, headers=AUTH)
    assert e._request("t", [], store.load_difficulty(e.conn, "es"), "es").unset_uses == 3
    assert after_reading(store.load_difficulty(e.conn, "es"), 0, 8).unset_uses == 3


def test_know_it_is_kept_and_the_least_seen_known_points_are_listed() -> None:
    c, _ = client("es")
    c.put("/api/grammar/es.future", json={"state": "normal"}, headers=AUTH)
    body = c.put("/api/grammar/es.imperfect", json={"state": "normal"}, headers=AUTH).json()
    states = {p["id"]: p["state"] for p in body["points"]}
    assert states["es.future"] == "normal" and states["es.preterite"] == "unset"
    assert body["least"] == ["es.imperfect", "es.future"]


def test_at_most_two_points_are_practiced_at_once() -> None:
    c, _ = client("es")
    assert (
        c.put("/api/grammar/es.pluperfect", json={"state": "practice"}, headers=AUTH).status_code
        == 200
    )
    assert (
        c.put("/api/grammar/es.future", json={"state": "practice"}, headers=AUTH).status_code == 200
    )
    third = c.put("/api/grammar/es.conditional", json={"state": "practice"}, headers=AUTH)
    assert third.status_code == 422
    assert third.json()["detail"] == "Practice at most 2 at a time. Set one to Know it first."
    # Avoiding has no limit, and setting one back to normal makes room.
    assert (
        c.put("/api/grammar/es.preterite", json={"state": "avoid"}, headers=AUTH).status_code == 200
    )
    c.put("/api/grammar/es.future", json={"state": "normal"}, headers=AUTH)
    states = {
        p["id"]: p["state"]
        for p in c.put(
            "/api/grammar/es.conditional", json={"state": "practice"}, headers=AUTH
        ).json()["points"]
    }
    assert states["es.conditional"] == "practice" and states["es.future"] == "normal"
    assert states["es.preterite"] == "avoid"
    assert c.put("/api/grammar/es.nope", json={"state": "avoid"}, headers=AUTH).status_code == 404
    assert c.put("/api/grammar/es.future", json={"state": "maybe"}, headers=AUTH).status_code == 422


def test_every_languages_choices_are_listed_for_forms_practice() -> None:
    c, engine = client("th")
    # Japanese's ます and past, and every case and aspect point, read as Know it until chosen
    # (the catalog's `known`), and are listed as defaults, which the app doesn't drill.
    known = {p.id: "normal" for p in POINTS.values() if p.known}
    assert {"ja.masu", "ja.past", "ru.genitive", "pl.perfective", "de.dative"} <= set(known)
    body = c.get("/api/grammar/choices", headers=AUTH).json()
    assert body == {"choices": known, "defaults": sorted(known), "cards": {}}
    c.put("/api/grammar/es.preterite", json={"state": "practice"}, headers=AUTH)
    c.put("/api/grammar/th.ever", json={"state": "avoid"}, headers=AUTH)
    store.set_grammar(engine.conn, "es.gone", "practice")  # a point since taken out of the catalog
    body = c.get("/api/grammar/choices", headers=AUTH).json()
    assert body["choices"] == {**known, "es.preterite": "practice", "th.ever": "avoid"}
    # Setting other points keeps a default a default, rather than storing it as the owner's.
    assert body["defaults"] == sorted(known)
    assert c.get("/api/grammar/choices").status_code == 401


def test_a_default_know_it_becomes_the_owners_once_set() -> None:
    c, _ = client("ru")
    assert c.get("/api/grammar/ru.genitive", headers=AUTH).json()["default"] is True
    c.put("/api/grammar/ru.genitive", json={"state": "normal"}, headers=AUTH)
    assert c.get("/api/grammar/ru.genitive", headers=AUTH).json()["default"] is False
    assert "ru.genitive" not in c.get("/api/grammar/choices", headers=AUTH).json()["defaults"]
    assert c.get("/api/grammar/ru.dative", headers=AUTH).json()["default"] is True
    assert c.get("/api/grammar/ru.past", headers=AUTH).json()["default"] is False


def test_choices_reach_the_request_for_their_own_language_only() -> None:
    c, engine = client("es")
    c.put("/api/grammar/es.pluperfect", json={"state": "practice"}, headers=AUTH)
    c.put("/api/grammar/es.preterite", json={"state": "avoid"}, headers=AUTH)
    from franki_reader.difficulty import Difficulty

    spanish = engine._request("t", [], Difficulty(), "es")
    assert (spanish.practice, spanish.avoid) == (("es.pluperfect",), ("es.preterite",))
    thai = engine._request("t", [], Difficulty(), "th")
    assert (thai.practice, thai.avoid) == ((), ())


# ==== JLPT levels (Japanese) ====

JAPANESE_N5 = {
    "ja.masu",
    "ja.past",
    "ja.te_iru",
    "ja.tai",
    "ja.te_kudasai",
    "ja.desu",
    "ja.ka",
    "ja.no",
    "ja.imasu",
    "ja.to",
    "ja.wo",
    "ja.suki",
    "ja.kono",
    "ja.counters",
    "ja.arimasu",
    "ja.naka_ue_shita",
    "ja.question_words",
    "ja.ni_iku",
    "ja.tonari",
    "ja.kara_made",
    "ja.de",
    "ja.mo",
    "ja.masenka",
    "ja.no_ga_suki",
    "ja.adjective_negative",
    "ja.adjective_noun",
    "ja.ne",
    "ja.deshou",
    "ja.adjective_past",
    "ja.te_kara",
    "ja.mae_ni",
    "ja.mou_mada",
    "ja.ta_koto",
    "ja.ichiban",
    "ja.hou_ga_ii",
    "ja.nakereba",
    "ja.te_mo_ii",
    "ja.kara_node",
    "ja.yori",
    "ja.tsumori",
    "ja.toki",
}
JAPANESE_N4 = {
    "ja.volitional",
    "ja.conditional",
    "ja.causative",
    "ja.te_shimau",
    "ja.sugiru",
    "ja.te_miru",
    "ja.kata",
    "ja.sou",
    "ja.relative",
    "ja.to_omou",
    "ja.tame_ni",
    "ja.te_ageru",
    "ja.koto_ga_dekiru",
}


def test_each_japanese_point_has_a_jlpt_level_and_other_languages_have_none() -> None:
    levels = {p.id: p.jlpt for p in points_for("ja")}
    assert {i for i, level in levels.items() if level == 4} == JAPANESE_N4
    assert {i for i, level in levels.items() if level == 3} == {"ja.keigo"}
    # The rest of what its course teaches is N5's.
    assert {i for i, level in levels.items() if level not in (3, 4)} == JAPANESE_N5
    assert {levels[i] for i in JAPANESE_N5} == {5}
    assert {p.jlpt for p in points_for("es")} == {0}
    body = client("ja")[0].get("/api/grammar", headers=AUTH).json()
    assert {p["id"]: p.get("jlpt") for p in body["points"]}["ja.keigo"] == 3
    assert "jlpt" not in client("es")[0].get("/api/grammar", headers=AUTH).json()["points"][0]


def test_knowing_through_a_level_sets_what_is_above_it_to_dont_know_it() -> None:
    c, e = client("ja")
    body = c.put("/api/grammar/level", json={"through": 5}, headers=AUTH).json()
    states = {p["id"]: p["state"] for p in body["points"]}
    assert {i for i, s in states.items() if s == "normal"} == JAPANESE_N5
    assert {i for i, s in states.items() if s == "avoid"} == JAPANESE_N4 | {"ja.keigo"}
    body = c.put("/api/grammar/level", json={"through": 1}, headers=AUTH).json()
    assert {p["state"] for p in body["points"]} == {"normal"}
    assert store.load_grammar(e.conn)["ja.keigo"] == "normal"


def test_a_level_keeps_practice_at_or_below_it_but_not_above_it() -> None:
    c, _ = client("ja")
    c.put("/api/grammar/ja.tai", json={"state": "practice"}, headers=AUTH)
    c.put("/api/grammar/ja.causative", json={"state": "practice"}, headers=AUTH)
    body = c.put("/api/grammar/level", json={"through": 5}, headers=AUTH).json()
    states = {p["id"]: p["state"] for p in body["points"]}
    assert states["ja.tai"] == "practice"
    assert states["ja.causative"] == "avoid"


def test_a_level_leaves_other_languages_choices_alone() -> None:
    c, e = client("es")
    c.put("/api/grammar/es.preterite", json={"state": "practice"}, headers=AUTH)
    c.put("/api/grammar/level", json={"through": 4}, headers=AUTH)  # Spanish has none: refused
    assert store.load_grammar(e.conn)["es.preterite"] == "practice"
    store.save_settings(e.conn, store.Settings(language="ja"))
    c.put("/api/grammar/level", json={"through": 4}, headers=AUTH)
    assert store.load_grammar(e.conn)["es.preterite"] == "practice"


def test_a_language_without_levels_refuses_one() -> None:
    c, _ = client("es")
    refused = c.put("/api/grammar/level", json={"through": 5}, headers=AUTH)
    assert refused.status_code == 422
    assert refused.json()["detail"] == "Spanish has no JLPT levels."
    for bad in (0, 6):
        assert c.put("/api/grammar/level", json={"through": bad}, headers=AUTH).status_code == 422
    assert c.put("/api/grammar/level", json={"through": 5}).status_code == 401


def test_a_catalog_jlpt_level_outside_one_to_five_stops_the_server(tmp_path: Path) -> None:
    from franki_reader import grammar as g

    entry = {
        "id": "ja.masu",
        "language": "ja",
        "name": "x",
        "note": "x",
        "example": "x",
        "level": 1,
        "jlpt": 6,
    }
    catalog = tmp_path / "points.json"
    catalog.write_text(json.dumps({"points": [entry]}), encoding="utf-8")
    with pytest.raises(ValueError, match="ja.masu has a JLPT level that isn't 1 to 5"):
        g._load(catalog, {"ja.masu": lambda w: []})


WORD_NAMED = {
    "de.sein",
    "de.du_sie",
    "de.articles",
    "de.possessive",
    "de.haben",
    "de.moegen",
    "de.nicht",
    "de.kein",
    "de.es_gibt",
    "de.place",
    "de.adjectives",
    "de.zum_zur",
    "de.gerade",
    "de.gern",
    "de.dass",
    "de.dieser",
    "de.ihn_sie_es",
    "de.es_ist",
    "de.mir_ist",
    "de.man_kann",
    "de.fuer",
    "de.um_zu",
    "de.superlative",
    "de.tut_weh",
    "de.relative",
    "de.comparative",
    "de.zu_infinitive",
    "de.hoffe_dass",
    "de.wenn",
    "es.ser",
    "es.usted",
    "es.articles",
    "es.possessive",
    "es.tener",
    "es.gustar",
    "es.no",
    "es.hay",
    "es.estar",
    "es.adjectives",
    "es.al_del",
    "es.creo_que",
    "es.personal_a",
    "es.demonstratives",
    "es.lo_la",
    "es.hace",
    "es.tener_frio",
    "es.se_puede",
    "es.por_para",
    "es.superlative",
    "es.duele",
    "es.relative",
    "es.estar_feeling",
    "es.porque",
    "es.comparative",
    "es.si",
    "fr.etre",
    "fr.tu_vous",
    "fr.articles",
    "fr.possessive",
    "fr.avoir",
    "fr.aimer",
    "fr.ne_pas",
    "fr.partitive",
    "fr.il_y_a",
    "fr.dans_sur",
    "fr.adjectives",
    "fr.aller_a",
    "fr.est_ce_que",
    "fr.on",
    "fr.je_pense_que",
    "fr.chez",
    "fr.demonstratives",
    "fr.le_la",
    "fr.il_fait",
    "fr.avoir_froid",
    "fr.il_faut",
    "fr.en",
    "fr.pour",
    "fr.superlative",
    "fr.avoir_mal",
    "fr.depuis",
    "fr.relative",
    "fr.parce_que",
    "fr.ne_plus",
    "fr.comparative",
    "fr.si",
    "nb.vaere",
    "nb.articles",
    "nb.possessive",
    "nb.like",
    "nb.ikke",
    "nb.det_er",
    "nb.i_paa",
    "nb.adjectives",
    "nb.infinitive",
    "nb.at",
    "nb.object_pronouns",
    "nb.demonstratives",
    "nb.den_det",
    "nb.det_regner",
    "nb.pleier",
    "nb.man",
    "nb.for_aa",
    "nb.vondt",
    "nb.som",
    "nb.fordi",
    "nb.da",
    "nb.vil_at",
    "nb.hvis",
    "nb.ville",
    *(p.id for p in POINTS.values() if p.id.startswith("th.")),
    "el.tha",
    "el.na",
    "el.eimai",
    "el.articles",
    "el.possessive",
    "el.echo",
    "el.mou_aresei",
    "el.den",
    "el.yparchei",
    "el.se",
    "el.adjectives",
    "el.boro_na",
    "el.prepei_na",
    "el.oti",
    "el.demonstratives",
    "el.object_pronouns",
    "el.kanei",
    "el.kryono",
    "el.superlative",
    "el.ponaei",
    "el.pou",
    "el.giati",
    "el.comparative",
    "el.allos_na",
    "el.an",
    "pl.future",
    "pl.conditional",
    "pl.czy",
    "pl.formal",
    "pl.possessive",
    "pl.that",
    "pl.demonstratives",
    "pl.impersonal",
    "pl.relative",
    "pl.because",
    "pl.if",
    "pl.purpose",
    "ru.future",
    "ru.conditional",
    "ru.to_be",
    "ru.formal",
    "ru.possessive",
    "ru.have",
    "ru.ne",
    "ru.there_isnt",
    "ru.that",
    "ru.demonstratives",
    "ru.feel",
    "ru.impersonal",
    "ru.superlative",
    "ru.hurts",
    "ru.relative",
    "ru.because",
    "ru.if",
    "ru.purpose",
    "ja.te_iru",
    "ja.tai",
    "ja.te_kudasai",
    "ja.conditional",
    "ja.te_shimau",
    "ja.desu",
    "ja.ka",
    "ja.no",
    "ja.imasu",
    "ja.to",
    "ja.wo",
    "ja.suki",
    "ja.kono",
    "ja.counters",
    "ja.arimasu",
    "ja.naka_ue_shita",
    "ja.question_words",
    "ja.ni_iku",
    "ja.tonari",
    "ja.kara_made",
    "ja.de",
    "ja.mo",
    "ja.masenka",
    "ja.no_ga_suki",
    "ja.adjective_negative",
    "ja.sugiru",
    "ja.ne",
    "ja.deshou",
    "ja.te_kara",
    "ja.mae_ni",
    "ja.mou_mada",
    "ja.te_miru",
    "ja.kata",
    "ja.ta_koto",
    "ja.ichiban",
    "ja.hou_ga_ii",
    "ja.nakereba",
    "ja.te_mo_ii",
    "ja.kara_node",
    "ja.sou",
    "ja.yori",
    "ja.tsumori",
    "ja.to_omou",
    "ja.tame_ni",
    "ja.te_ageru",
    "ja.koto_ga_dekiru",
    "ja.toki",
}


def test_word_named_points_are_the_ones_whose_name_is_the_word_itself() -> None:
    assert {p.id for p in POINTS.values() if p.word_named} == WORD_NAMED
    entries = json.loads(CATALOG.read_text(encoding="utf-8"))["points"]
    assert all(isinstance(e["word_named"], bool) for e in entries if "word_named" in e)
    assert {e["id"] for e in entries if e.get("word_named")} == WORD_NAMED


def test_a_catalog_word_named_that_isnt_true_or_false_stops_the_server(tmp_path: Path) -> None:
    from franki_reader import grammar as g

    entry = {
        "id": "ja.masu",
        "language": "ja",
        "name": "x",
        "note": "x",
        "example": "x",
        "level": 1,
    }
    catalog = tmp_path / "points.json"
    catalog.write_text(json.dumps({"points": [{**entry, "word_named": "yes"}]}), encoding="utf-8")
    with pytest.raises(ValueError, match="ja.masu has a word_named that isn't true or false"):
        g._load(catalog, {"ja.masu": lambda w: []})
