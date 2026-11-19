import json
import os
import threading
from pathlib import Path
from typing import Literal, TypedDict

ResultKind = Literal["understood", "not_this"]

FEEDBACK_FILE = Path(os.environ.get("FEEDBACK_STORE_PATH", Path(__file__).resolve().parent / "feedback_counts.json"))

_lock = threading.Lock()


class Counts(TypedDict):
    understood: int
    not_this: int


def _read_store() -> dict[str, Counts]:
    if not FEEDBACK_FILE.exists():
        return {}
    try:
        with open(FEEDBACK_FILE, "r", encoding="utf-8") as f:
            raw = json.load(f)
    except (json.JSONDecodeError, OSError):
        return {}
    if not isinstance(raw, dict):
        return {}
    store: dict[str, Counts] = {}
    for item_id, value in raw.items():
        if not isinstance(value, dict):
            continue
        understood = value.get("understood", 0)
        not_this = value.get("not_this", 0)
        store[item_id] = {
            "understood": understood if isinstance(understood, int) else 0,
            "not_this": not_this if isinstance(not_this, int) else 0,
        }
    return store


def _write_store(store: dict[str, Counts]) -> None:
    FEEDBACK_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(FEEDBACK_FILE, "w", encoding="utf-8") as f:
        json.dump(store, f)


def _offset_enabled() -> bool:
    return os.environ.get("FEEDBACK_OFFSET_MODE", "").lower() == "true"


def _offset_for(result: ResultKind) -> int:
    key = "FEEDBACK_OFFSET_UNDERSTOOD" if result == "understood" else "FEEDBACK_OFFSET_NOT_THIS"
    raw = os.environ.get(key, "0")
    try:
        return int(raw)
    except ValueError:
        return 0


def apply_offset(counts: Counts) -> Counts:
    if not _offset_enabled():
        return counts
    return {
        "understood": counts["understood"] + _offset_for("understood"),
        "not_this": counts["not_this"] + _offset_for("not_this"),
    }


def record_feedback(item_id: str, result: ResultKind) -> Counts:
    with _lock:
        store = _read_store()
        current = store.get(item_id, {"understood": 0, "not_this": 0})
        current[result] += 1
        store[item_id] = current
        _write_store(store)
        return dict(current)


def get_counts(item_id: str) -> Counts:
    with _lock:
        store = _read_store()
        return store.get(item_id, {"understood": 0, "not_this": 0})
