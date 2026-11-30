"""duolingo_words: the current course's learned words, sorted against a real collection, with Duolingo and Read & Listen scripted."""

from __future__ import annotations

import base64
import json

import httpx
import pytest

from anki.collection import Collection  # noqa: F401 - first, for the anki package's imports
from conftest import call, call_error
from franki_mcp import duolingo
from franki_mcp.duolingo import DuolingoClient, clean_token, progressed_skills, sort_words, user_id
from franki_mcp.reader import ReaderClient, ReaderSettings
from mcp import Client
from mcp.server.mcpserver import MCPServer

pytestmark = pytest.mark.anyio


def jwt(sub: object = 12345) -> str:
    part = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")  # noqa: E731
    return f"{part({'alg': 'HS256'})}.{part({'sub': sub})}.signature"


def test_the_user_id_is_the_tokens_sub_and_a_pasted_cookie_is_tidied():
    assert user_id(jwt()) == 12345
    assert user_id(jwt("678")) == 678
    assert clean_token(f' "jwt_token={jwt()}" ') == jwt()
    with pytest.raises(Exception, match="three parts"):
        user_id("not-a-token")
    with pytest.raises(Exception, match="no Duolingo user id"):
        user_id(jwt(None))


def test_only_skills_with_something_finished_are_sent_as_progressed():
    course = {"skills": [
        [{"id": "a", "finishedLevels": 1, "finishedLessons": 0}, {"id": "b", "finishedLevels": 0, "finishedLessons": 0}],
        [{"id": "c", "finishedLevels": 0, "finishedLessons": 3}],
    ]}  # fmt: skip
    assert progressed_skills(course) == [
        {"finishedLevels": 1, "finishedSessions": 0, "skillId": {"id": "a"}},
        {"finishedLevels": 0, "finishedSessions": 3, "skillId": {"id": "c"}},
    ]
    assert progressed_skills({}) == []


def test_words_are_sorted_into_to_add_left_out_and_already_have():
    words = [{"text": t, "translations": [t.upper()]} for t in ("Bier", "Bär", "Haus", "guten Morgen", "trinken", "Zwerg")]
    ranks = {"Bier": 2100, "Bär": 7200, "Haus": 150, "guten Morgen": None, "trinken": 400, "Zwerg": None}
    known = {"Haus": [{"note_id": 1, "entry": "Haus", "matched": "entry"}]}
    lists = sort_words(words, ranks, {"guten Morgen"}, known, {"trinken": ["austrinken (in phrase)"]}, top=5000)
    assert [w["word"] for w in lists["to_add"]] == ["trinken", "Bier", "guten Morgen"]
    assert lists["to_add"][0]["see"] == ["austrinken (in phrase)"]
    assert lists["to_add"][2]["phrase"] is True
    # Past the cutoff, then not on the list at all.
    assert [(w["word"], w["rank"]) for w in lists["left_out"]] == [("Bär", 7200), ("Zwerg", None)]
    assert lists["already_have"] == [{"word": "Haus", "notes": known["Haus"]}]
    # A tighter cutoff leaves more out.
    assert [w["word"] for w in sort_words(words, ranks, set(), known, {}, top=1000)["to_add"]] == ["trinken"]


RANKS = {"Haus": 150, "trinken": 400, "Bier": 2100, "Bär": 7200, "Zwerg": None, "guten Morgen": None}
LEXEMES = [{"text": t, "translations": [f"{t} in English"], "audioURL": "https://x/a.mp3", "isNew": False} for t in RANKS]


def scripted(seen: list[httpx.Request], *, course: dict | None = None, status: int = 200, per_page: int = 4):
    """Duolingo, answering for a German course with LEXEMES learned, `per_page` to a page."""
    course = course or {"learningLanguage": "de", "fromLanguage": "en", "title": "German",
                        "skills": [[{"id": "s1", "finishedLevels": 2, "finishedLessons": 0}]]}  # fmt: skip

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if status != 200:
            return httpx.Response(status, text="no")
        if request.method == "GET":
            return httpx.Response(200, json={"currentCourse": course})
        start = int(request.url.params["startIndex"])
        page = LEXEMES[start : start + per_page]
        following = start + per_page if start + per_page < len(LEXEMES) else None
        return httpx.Response(200, json={"learnedLexemes": page, "pagination": {"totalLexemes": len(LEXEMES), "nextStartIndex": following}})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def reader_ranks(seen: list[httpx.Request]) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = json.loads(request.content)
        known = RANKS if body["language"] == "de" else {}
        return httpx.Response(200, json={"ranks": {w: known.get(w) for w in body["words"]},
                                         "phrases": [w for w in body["words"] if " " in w]})  # fmt: skip

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def client_for(cm, duo: DuolingoClient, reader_seen: list[httpx.Request] | None = None, reader_on: bool = True) -> Client:
    settings = ReaderSettings("http://reader:8080", "open sesame") if reader_on else None
    server = MCPServer("test")
    duolingo.register(server, cm, ReaderClient(settings, reader_ranks(reader_seen if reader_seen is not None else [])), duo)
    return Client(server)


def german(desktop) -> list[int]:
    note = lambda **f: json.dumps(f)  # noqa: E731
    return desktop.run(
        "add-notetype", "Omnilanguage", "Entry,Meaning,Language,Plural",
        "+", "add-fields-note", "Omnilanguage", "Deutsch", note(Entry="Haus", Meaning="house", Language="german", Plural="Häuser"),
        "+", "add-fields-note", "Omnilanguage", "Deutsch", note(Entry="Biergarten", Meaning="beer garden", Language="german", Plural="Biergärten"),
        "+", "sync",
    )["notes"]  # fmt: skip


async def test_reads_every_page_of_the_current_course_and_sorts_it(cm, desktop):
    haus, _ = german(desktop)
    seen: list[httpx.Request] = []
    async with client_for(cm, DuolingoClient(jwt(), scripted(seen))) as c:
        out = await call(c, "duolingo_words")
    assert out["course"] == {"title": "German", "language": "german", "code": "de", "from": "en"}
    assert out["learned"] == 6 and out["tag"] == "source::duolingo"
    assert [w["word"] for w in out["to_add"]] == ["trinken", "Bier", "guten Morgen"]
    assert out["to_add"][1] == {"word": "Bier", "translations": ["Bier in English"], "rank": 2100}
    assert [w["word"] for w in out["left_out"]] == ["Bär", "Zwerg"]
    assert out["already_have"] == [{"word": "Haus", "notes": [{"note_id": haus, "entry": "Haus", "matched": "entry"}]}]
    assert out["counts"] == {"to_add": 3, "left_out": 2, "already_have": 1}

    get, first, second = seen
    assert get.url.path == "/2017-06-30/users/12345" and get.url.params["fields"] == "currentCourse"
    assert get.headers["Authorization"] == f"Bearer {jwt()}"
    assert first.method == "POST" and first.url.path == "/2017-06-30/users/12345/courses/de/en/learned-lexemes"
    assert json.loads(first.content) == {"lastTotalLexemeCount": 0,
                                         "progressedSkills": [{"finishedLevels": 2, "finishedSessions": 0, "skillId": {"id": "s1"}}]}  # fmt: skip
    assert [r.url.params["startIndex"] for r in (first, second)] == ["0", "4"]


async def test_a_smaller_top_leaves_more_out(cm, desktop):
    german(desktop)
    async with client_for(cm, DuolingoClient(jwt(), scripted([]))) as c:
        out = await call(c, "duolingo_words", top=1000)
    assert [w["word"] for w in out["to_add"]] == ["trinken", "guten Morgen"]
    assert [w["word"] for w in out["left_out"]] == ["Bier", "Bär", "Zwerg"]


async def test_says_what_to_fix(cm, desktop):
    german(desktop)
    async with client_for(cm, DuolingoClient(None)) as c:
        assert "DUOLINGO_JWT" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([], status=401))) as c:
        assert "password changes" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([], status=403))) as c:
        assert "Try again later" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([], course={"learningLanguage": "it", "fromLanguage": "en", "title": "Italian"}))) as c:
        assert "Italian" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([], course={"title": "German"}))) as c:
        assert "may have changed" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([])), reader_on=False) as c:
        assert "READER_PASSPHRASE" in await call_error(c, "duolingo_words")
    async with client_for(cm, DuolingoClient(jwt(), scripted([]))) as c:
        assert "from 1 to 10000" in await call_error(c, "duolingo_words", top=0)
