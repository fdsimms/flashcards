"""Keeps copies of the collection on the sync server, one a night, so a bad sync or a mistaken upload can be
undone. (docker-compose.yml, `backup`; README.md, Backups.)

It asks the sync server for the whole collection as a device does, and never opens the server's own
file: the server needs that to itself, and a sync fails while anyone else has it open. It only ever
downloads. A sync another device has under way as it does so fails, and works when tried again, which is why
it runs at an hour when nobody should be studying. Media isn't in it: every device has its own copy, and
so does the MCP.

Each copy is a collection package Anki can import. One that can't be made, or is empty or damaged, is
tried again an hour later, and nothing older is removed until a new one is in place."""

from __future__ import annotations

import os
import re
import tempfile
import time
from collections.abc import Iterable
from datetime import date, datetime, timedelta
from pathlib import Path

from anki.collection import Collection

# When the night's copy is made, in the server's TZ: after the study day has turned over (4 AM by default).
HOUR = 5
# How many of the newest copies are kept, and beside them the first of each of how many months.
DAYS = 14
MONTHS = 12
TRY_AGAIN_SECONDS = 60 * 60

_NAME = re.compile(r"^collection-(\d{4}-\d{2}-\d{2})\.colpkg$")


class BackupFailed(Exception):
    """Why there's no new copy."""


def night_of(now: datetime) -> date:
    """The night a copy made now counts for: the day before's until `HOUR`."""
    return (now - timedelta(hours=HOUR)).date()


def path_for(folder: Path, night: date) -> Path:
    return folder / f"collection-{night.isoformat()}.colpkg"


def kept(folder: Path) -> list[date]:
    """The nights there's a copy for, oldest first."""
    return sorted(date.fromisoformat(m[1]) for f in folder.iterdir() if (m := _NAME.match(f.name)))


def outdated(nights: Iterable[date]) -> list[date]:
    """The copies to remove: all but the newest `DAYS` and the first of each of the newest `MONTHS` months."""
    nights = sorted(nights)
    firsts: dict[tuple[int, int], date] = {}
    for night in nights:
        firsts.setdefault((night.year, night.month), night)
    keep = set(nights[-DAYS:]) | set(list(firsts.values())[-MONTHS:])
    return [night for night in nights if night not in keep]


def back_up(endpoint: str, user: str, password: str, folder: Path, night: date) -> Path:
    """Downloads the collection, checks it, and puts it in `folder` as that night's copy."""
    target = path_for(folder, night)
    partial = folder / "collection.partial"
    with tempfile.TemporaryDirectory() as work:
        col = Collection(str(Path(work) / "collection.anki2"))
        try:
            auth = col.sync_login(user, password, endpoint)
            auth.endpoint = endpoint
            col.close_for_full_sync()
            col.full_upload_or_download(auth=auth, server_usn=None, upload=False)
            col.reopen(after_full_sync=True)
            if not col.card_count():
                raise BackupFailed("the collection on the server is empty")
            damage = col.db.scalar("PRAGMA quick_check")
            if damage != "ok":
                raise BackupFailed(f"the collection on the server is damaged ({damage})")
            col.export_collection_package(str(partial), include_media=False, legacy=False)
            partial.replace(target)
        finally:
            partial.unlink(missing_ok=True)
            if col.db:
                col.close()
    return target


def run_if_due(endpoint: str, user: str, password: str, folder: Path, now: datetime) -> bool:
    """Makes the night's copy unless it's there, then removes what's outdated. Whether there's a copy for the
    night; one that failed says why in the log."""
    night = night_of(now)
    if path_for(folder, night).exists():
        return True
    try:
        made = back_up(endpoint, user, password, folder, night)
    except Exception as e:  # noqa: BLE001 - Anki raises its own types, and the next night still has to run
        last = kept(folder)
        print(f"Couldn't back up the collection: {e}. The newest copy is {last[-1] if last else 'none'}. "
              "Trying again in an hour.", flush=True)
        return False
    for old in outdated(kept(folder)):
        path_for(folder, old).unlink()
    print(f"Backed up the collection: {made.name}, {made.stat().st_size / 1_000_000:.1f} MB.", flush=True)
    return True


def main() -> None:
    folder = Path(os.environ.get("BACKUP_DIR", "/backups"))
    # The sync server starts alongside this one.
    time.sleep(30)
    while True:
        run_if_due(os.environ["ANKI_SYNC_ENDPOINT"], os.environ["ANKI_USER"], os.environ["ANKI_PASSWORD"],
                   folder, datetime.now())
        time.sleep(TRY_AGAIN_SECONDS)


if __name__ == "__main__":
    main()
