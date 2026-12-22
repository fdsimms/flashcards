"""Files kept on disk whole or not at all: a recording is served for as long as its file is there, so
one cut short by a full disk or a restart would play cut short for good."""

import uuid
from pathlib import Path


def write_whole(path: Path, data: bytes) -> None:
    """Writes `data` beside `path` and moves it into place once it's all there. Two writes of one file
    at once each have their own, so neither moves the other's half into place."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(f"{path.name}.{uuid.uuid4().hex}.part")
    try:
        partial.write_bytes(data)
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)
