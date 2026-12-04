"""Nothing under `server/` compares a Claude response's stop reason by hand.

A refusal and an answer cut off at `max_tokens` are different failures: a cut-off told as "Claude
didn't answer" sends the learner to retry something that is likely to be cut off again, and that
mix-up was copied into every call. Calls read their answer through `answer_text` (and
`is_cut_off`) in `claude_errors.py`, which raises `Refused` or `CutOff` so each can be told apart.
"""

import ast
from pathlib import Path

SERVER = Path(__file__).resolve().parents[2]
HELPER = SERVER / "reader" / "src" / "franki_reader" / "claude_errors.py"
SKIPPED = {"node_modules", "__pycache__"}


def python_files() -> list[Path]:
    return [
        p
        for p in SERVER.rglob("*.py")
        if not any(part.startswith(".") or part in SKIPPED for part in p.relative_to(SERVER).parts)
    ]


def is_stop_reason(node: ast.expr) -> bool:
    return (isinstance(node, ast.Attribute) and node.attr == "stop_reason") or (
        isinstance(node, ast.Name) and node.id == "stop_reason"
    )


def comparisons(source: str) -> list[int]:
    """The lines comparing a stop reason: `==`, `in`, `!=` and the rest, or a `match` on one."""

    def compares(node: ast.AST) -> bool:
        if isinstance(node, ast.Compare):
            return any(is_stop_reason(n) for n in [node.left, *node.comparators])
        return isinstance(node, ast.Match) and is_stop_reason(node.subject)

    return [n.lineno for n in ast.walk(ast.parse(source)) if compares(n)]  # type: ignore[attr-defined]


def test_scans_the_server() -> None:
    files = python_files()
    assert HELPER in files
    assert len(files) > 50


def test_catches_every_spelling_it_is_meant_to() -> None:
    assert comparisons('if response.stop_reason in ("refusal", "max_tokens"):\n    pass')
    assert comparisons('if r.stop_reason == "refusal" or text is None:\n    pass')
    assert comparisons('ok = "max_tokens" != response.stop_reason')
    assert comparisons('match response.stop_reason:\n    case "refusal":\n        pass')
    assert comparisons('if stop_reason == "max_tokens":\n    pass')
    assert not comparisons('log.warning("No IPA (%s)", response.stop_reason)')
    assert not comparisons('Fake(stop_reason="max_tokens")')


def test_only_the_helper_compares_a_stop_reason() -> None:
    hits = [
        f"{p.relative_to(SERVER)}:{line}"
        for p in python_files()
        if p != HELPER
        for line in comparisons(p.read_text(encoding="utf-8"))
    ]
    assert hits == [], "read the answer with answer_text (claude_errors.py) instead"


def test_the_helper_still_does() -> None:
    assert comparisons(HELPER.read_text(encoding="utf-8"))
