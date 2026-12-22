"""The sync server's nightly copies of the collection (server/backup.py), against a real sync server.
Here because this folder has one, and Anki, to test with."""

from __future__ import annotations

import importlib.util
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from anki.collection import Collection, ImportAnkiPackageRequest  # noqa: F401 - first, for the anki package's imports

_spec = importlib.util.spec_from_file_location("backup", Path(__file__).resolve().parents[2] / "backup.py")
backup = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(backup)

NOW = datetime(2026, 12, 22, 12)


@pytest.fixture
def folder(tmp_path):
    (tmp_path / "backups").mkdir()
    return tmp_path / "backups"


def names(folder):
    return sorted(f.name for f in folder.iterdir())


def test_a_copy_restores_to_the_collection_and_later_syncs_go_on(desktop, sync_server, folder, tmp_path):
    assert backup.run_if_due(sync_server, "user", "pass", folder, NOW)
    assert names(folder) == ["collection-2026-12-22.colpkg"]
    # The server still takes changes, and has nothing to send back: the copy changed nothing there.
    desktop.run("add-note", "Basic", "Default", "after", "the copy", "+", "sync")

    restored = tmp_path / "restored"
    restored.mkdir()
    col = Collection(str(restored / "empty.anki2"))
    backend = col._backend
    col.close()
    backend.import_collection_package(
        col_path=str(restored / "collection.anki2"), backup_path=str(folder / "collection-2026-12-22.colpkg"),
        media_folder=str(restored / "collection.media"), media_db=str(restored / "collection.media.db2"))
    original = Collection(str(desktop.path))
    copy = Collection(str(restored / "collection.anki2"))
    try:
        assert copy.card_count() == original.card_count() - 1
        assert copy.db.scalar("SELECT COUNT(*) FROM revlog") == original.db.scalar("SELECT COUNT(*) FROM revlog")
    finally:
        original.close()
        copy.close()


def test_one_copy_a_night_and_the_night_turns_at_five(desktop, sync_server, folder):
    early = datetime(2026, 12, 22, 4, 59)
    assert backup.run_if_due(sync_server, "user", "pass", folder, early)
    assert backup.run_if_due("http://127.0.0.1:1/", "user", "pass", folder, early)  # there already: not asked for
    assert backup.run_if_due(sync_server, "user", "pass", folder, early + timedelta(minutes=1))
    assert names(folder) == ["collection-2026-12-21.colpkg", "collection-2026-12-22.colpkg"]


@pytest.mark.parametrize("password", ["pass", "wrong"])
def test_an_empty_server_or_a_refused_one_leaves_the_copies_alone(sync_server, folder, capsys, password):
    for day in range(1, 31):
        backup.path_for(folder, date(2026, 11, day)).write_bytes(b"kept")
    before = names(folder)
    assert not backup.run_if_due(sync_server, "user", password, folder, NOW)
    assert names(folder) == before
    said = capsys.readouterr().out
    assert "2026-11-30" in said and (password == "wrong" or "is empty" in said)


def test_keeps_two_weeks_and_the_first_of_each_month_for_a_year():
    start = date(2025, 1, 10)
    nights: list[date] = []
    for n in range(700):  # a night at a time, as it runs, not all at once
        nights.append(start + timedelta(days=n))
        gone = set(backup.outdated(nights))
        nights = [night for night in nights if night not in gone]
    last = start + timedelta(days=699)
    assert nights[-14:] == [last - timedelta(days=d) for d in range(13, -1, -1)]
    older = nights[:-14]
    assert all(night.day == 1 for night in older)
    assert len({(n.year, n.month) for n in nights}) == 12
