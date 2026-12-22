"""A recording kept on disk is whole or isn't there, so one whose write failed is made again."""

import errno
import re
import threading
from pathlib import Path

import pytest
from test_clips import Cutter, leveled, podcast_text
from test_own_text import AUTH

from franki_reader.routes import clips
from franki_reader.whole_file import write_whole

SRC = Path(__file__).resolve().parent.parent / "src" / "franki_reader"


def full_disk(monkeypatch: pytest.MonkeyPatch, after: int) -> None:
    """The disk fills up `after` bytes into each file."""
    write = Path.write_bytes

    def cut_short(self: Path, data: bytes) -> int:
        write(self, data[:after])
        raise OSError(errno.ENOSPC, "No space left on device")

    monkeypatch.setattr(Path, "write_bytes", cut_short)


def test_a_write_cut_short_leaves_nothing_and_keeps_what_was_there(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    kept = tmp_path / "new" / "kept.mp3"
    write_whole(kept, b"ID3 first")
    with monkeypatch.context() as m:
        full_disk(m, 3)
        for path in (kept, tmp_path / "new" / "other.mp3"):
            with pytest.raises(OSError, match="No space"):
                write_whole(path, b"ID3 second")
    assert [p.name for p in kept.parent.iterdir()] == ["kept.mp3"]
    assert kept.read_bytes() == b"ID3 first"


def test_one_file_written_twice_at_once_is_one_of_them_whole(tmp_path: Path) -> None:
    path = tmp_path / "a.mp3"
    bodies = [bytes([n]) * 200_000 for n in range(8)]
    threads = [threading.Thread(target=write_whole, args=(path, b)) for b in bodies]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert path.read_bytes() in bodies
    assert [p.name for p in tmp_path.iterdir()] == ["a.mp3"]


def test_a_podcasts_clip_the_disk_had_no_room_for_is_cut_again(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(clips, "normalize_loudness", leveled)
    c, text_id = podcast_text(tmp_path, Cutter())
    with c:
        with monkeypatch.context() as m, pytest.raises(OSError, match="No space"):
            full_disk(m, 5)
            c.get(f"/api/texts/{text_id}/lines/1/clip", headers=AUTH)
        got = c.get(f"/api/texts/{text_id}/lines/1/clip", headers=AUTH)
        assert got.content.endswith(b"4000-6000")


def test_every_file_the_server_keeps_is_written_whole() -> None:
    bare = [
        str(path.relative_to(SRC))
        for path in SRC.rglob("*.py")
        if path.name not in ("whole_file.py", "openapi.py")
        and re.search(r"\.write_(bytes|text)\b|open\([^)]*[\"'][wax]b?\+?[\"']", path.read_text())
    ]
    assert bare == [], "Use whole_file.write_whole, or a file cut short is served for good"
