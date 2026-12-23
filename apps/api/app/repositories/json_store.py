"""Per-user storage on local disk: one folder per user id, one JSON file per collection, atomic writes.

This is the LOCAL storage used for development and for running without Supabase. The Supabase tables exist
(supabase/migrations) but a Supabase-backed repository is NOT implemented in this version.
Because every path is built from the verified user id, one user can never read another user's files.
"""
import json
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app.core.auth import USER_ID_PATTERN
from engine.data.store import ParquetStore

_lock = threading.RLock()


def _json_default(value):
    """numpy numbers/bools are not JSON types. Convert them instead of failing a save."""
    import numpy as np
    if isinstance(value, np.generic):
        return value.item()
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return uuid.uuid4().hex


class UserSpace:
    def __init__(self, data_dir: str | Path, user_id: str):
        if not USER_ID_PATTERN.match(user_id):
            raise ValueError("invalid user id")
        self.root = Path(data_dir) / "users" / user_id
        (self.root / "candles").mkdir(parents=True, exist_ok=True)
        (self.root / "records").mkdir(parents=True, exist_ok=True)
        self.candles = ParquetStore(self.root / "candles")

    def collection(self, name: str) -> "Collection":
        return Collection(self.root / "records" / f"{name}.json")


class Collection:
    def __init__(self, path: Path):
        self.path = path

    def _read(self) -> dict:
        if not self.path.exists():
            return {}
        return json.loads(self.path.read_text())

    def _write(self, data: dict) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, default=_json_default))
        os.replace(tmp, self.path)

    def list(self) -> list[dict]:
        with _lock:
            return sorted(self._read().values(), key=lambda r: r.get("created_at", ""), reverse=True)

    def get(self, record_id: str) -> dict | None:
        with _lock:
            return self._read().get(record_id)

    def put(self, record: dict) -> dict:
        with _lock:
            data = self._read()
            data[record["id"]] = record
            self._write(data)
        return record

    def delete(self, record_id: str) -> bool:
        with _lock:
            data = self._read()
            existed = data.pop(record_id, None) is not None
            self._write(data)
        return existed
