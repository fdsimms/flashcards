"""
One loudness for the audio notes hold: the tool that levels it (`normalize_audio`), and the hourly job
that levels WaniKani's recordings as they arrive.

Everything the servers record or download is leveled before it's saved (franki_speech.loudness), but a
word handed over from WaniKani comes with WaniKani's own recording, which the phone saves as it is
(`productionService.ts` in src/wanikani) because it has nothing to level it with. Those come 3 to 16 LU
under that level, so the job looks for them and puts a leveled copy in each note's Audio.
"""

from __future__ import annotations

import logging
import os
import re
from typing import Any

import anyio

from anki.collection import Collection  # first: the anki package's modules import each other
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from .collection import CollectionManager
from .speech import TARGET_LUFS, TOLERANCE_LU, LoudnessError, leveled_filename, measure_loudness, normalize_loudness
from .tools import SOUND, WRITE, _check_fields, _get_note

MAX_NOTES_PER_CALL = 20
FIELD = "Audio"
# A recording as the phone names it (`audioFileName` in src/wanikani/production.ts). Its leveled copy has
# another name (`leveled_filename`), which is how a note already done is told from one still to do.
WANIKANI_FILE = re.compile(r"wanikani-\d+-\d+\.mp3")
WANIKANI_SEARCH = f'"note:Omnilanguage" "{FIELD}:*wanikani-*"'
AT_TARGET = "already at the target level"
NOT_MEASURABLE = "skipped: nothing to measure (silent or too short)"
FIRST_RUN_DELAY = 5 * 60
EVERY = 60 * 60

log = logging.getLogger(__name__)


def _sounds(value: str) -> list[str]:
    """The files a field plays, each once."""
    return list(dict.fromkeys(m[len("[sound:"):-1] for m in SOUND.findall(value)))


def _gather(col: Collection, note_ids: list[int], field: str | None) -> list[dict[str, Any]]:
    """Every sound of the notes, with its bytes (`data`) or why it can't be read (`error`)."""
    out: list[dict[str, Any]] = []
    media = col.media.dir()
    for nid in note_ids:
        try:
            note = _get_note(col, nid)
            if field is not None:
                _check_fields(note.note_type(), {field: ""})
        except ToolError as e:
            out.append({"note_id": nid, "error": str(e)})
            continue
        found = False
        for f in [field] if field is not None else note.keys():
            for name in _sounds(note[f]):
                found = True
                if os.path.basename(name) != name:
                    # A name with a path in it would read outside the media folder.
                    out.append({"note_id": nid, "field": f, "file": name, "error": "The file name has a path in it, so it isn't in the media folder."})
                    continue
                path = os.path.join(media, name)
                entry: dict[str, Any] = {"note_id": nid, "field": f, "file": name}
                if not os.path.isfile(path):
                    entry["error"] = "The file isn't in the media folder."
                else:
                    with open(path, "rb") as fh:
                        entry["data"] = fh.read()
                out.append(entry)
        if not found:
            out.append({"note_id": nid, "error": "The note has no audio" + (f" in {field}." if field else ".")})
    return out


def _save(col: Collection, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    for it in items:
        if "leveled" not in it:
            continue
        try:
            note = _get_note(col, it["note_id"])
        except ToolError as e:
            it.pop("leveled")
            it["error"] = str(e)
            continue
        old = f"[sound:{it['file']}]"
        if old not in note[it["field"]]:
            it["error"] = "The note changed while the audio was being leveled. Nothing was saved; try it again."
            continue
        name = col.media.write_data(it["new_file"], it.pop("leveled"))
        note[it["field"]] = note[it["field"]].replace(old, f"[sound:{name}]")
        col.update_note(note)
        it["new_file"], it["status"] = name, "leveled"
    return items


async def level(cm: CollectionManager, note_ids: list[int], field: str | None, dry_run: bool) -> dict[str, Any]:
    """`normalize_audio`'s work: each sound measured and, unless `dry_run`, one off the target replaced in its note."""
    items = await cm.read(lambda col: _gather(col, note_ids, field))
    for it in items:
        data = it.pop("data", None)
        if data is None:
            continue
        try:
            lufs = await measure_loudness(data)
            if lufs is None:
                it["status"] = NOT_MEASURABLE
                continue
            it["loudness_lufs"] = round(lufs, 1)
            if abs(lufs - TARGET_LUFS) <= TOLERANCE_LU:
                it["status"] = AT_TARGET
            elif dry_run:
                it["status"] = "would be leveled"
            else:
                rate = 24000 if it["file"].startswith("franki-tts-") else 44100
                it["leveled"] = await normalize_loudness(data, sample_rate=rate)
                it["new_file"] = leveled_filename(data)
        except LoudnessError as e:
            it["error"] = str(e)
    if dry_run or not any("leveled" in it for it in items):
        return {"changed": 0, "results": items}
    results = await cm.write(lambda col: _save(col, items), media=True)
    for it in results:
        it.pop("leveled", None)
    return {"changed": sum(1 for r in results if r.get("status") == "leveled"), "results": results}


def _waiting(col: Collection, done: set[str]) -> tuple[list[int], bool]:
    """The notes whose Audio is still WaniKani's own recording, apart from files in `done`, and whether
    another has one that hasn't reached this copy's media folder yet."""
    media = col.media.dir()
    here: list[int] = []
    missing = False
    for nid in col.find_notes(WANIKANI_SEARCH):
        files = [f for f in _sounds(col.get_note(nid)[FIELD]) if WANIKANI_FILE.fullmatch(f) and f not in done]
        if any(os.path.isfile(os.path.join(media, f)) for f in files):
            here.append(nid)
        elif files:
            missing = True
    return here, missing


async def auto_level(cm: CollectionManager, done: set[str]) -> int:
    """One pass of the hourly job. Returns how many recordings were replaced. `done` collects the files
    that need nothing (already at the level, or silent), so they aren't measured again every hour."""
    here, missing = await cm.read(lambda col: _waiting(col, done))
    changed = 0
    for start in range(0, len(here), MAX_NOTES_PER_CALL):
        out = await level(cm, here[start : start + MAX_NOTES_PER_CALL], FIELD, dry_run=False)
        changed += out["changed"]
        for r in out["results"]:
            if r.get("status") in (AT_TARGET, NOT_MEASURABLE):
                done.add(r["file"])
            elif "error" in r:
                log.info("not leveled, note %s: %s", r["note_id"], r["error"])
    if missing:
        # The note came before its recording: a read syncs no media, so ask for it, and the next run levels it.
        await cm.sync_now()
    return changed


async def auto_level_loop(cm: CollectionManager, first_delay: float = FIRST_RUN_DELAY, every: float = EVERY) -> None:
    """Every hour, levels the recordings WaniKani's words brought with them since the last run."""
    done: set[str] = set()
    await anyio.sleep(first_delay)
    while True:
        try:
            if changed := await auto_level(cm, done):
                log.info("WaniKani recordings leveled: %d", changed)
        except Exception:  # noqa: BLE001 - a failed run waits for the next one
            log.exception("leveling WaniKani recordings failed")
        await anyio.sleep(every)


def register(server: MCPServer, cm: CollectionManager) -> None:
    """The leveling tool: normalize_audio."""

    @server.tool(annotations=WRITE)
    async def normalize_audio(
        note_ids: list[int],
        field: str | None = None,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """Levels the loudness of audio notes already have (up to 20 notes a call), so cards don't
        play louder or quieter than one another. Each [sound:...] file in `field` (every field when
        omitted) is measured; one more than 1 LU from the target (-16 LUFS) is replaced in the note
        by a leveled MP3 copy, and one close enough is left alone. The old file stays in the media
        folder (other notes may use it); delete_media removes it once nothing does. The recordings
        WaniKani's words come with are leveled by the server every hour, so they need no call.
        - With dry_run (the default) each file is measured and nothing changes: show the user what would
          be leveled, then call again with dry_run=false.
        """
        note_ids = list(dict.fromkeys(note_ids))  # a note listed twice is one note
        if len(note_ids) > MAX_NOTES_PER_CALL:
            raise ToolError(f"Up to {MAX_NOTES_PER_CALL} notes a call; send the rest in another.")
        return await level(cm, note_ids, field, dry_run)
