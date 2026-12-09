import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def isolated_store(tmp_path, monkeypatch):
    store_path = tmp_path / "feedback_counts.json"
    monkeypatch.setenv("FEEDBACK_STORE_PATH", str(store_path))
    monkeypatch.delenv("FEEDBACK_OFFSET_MODE", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    import app.feedback as feedback_module

    monkeypatch.setattr(feedback_module, "FEEDBACK_FILE", store_path)
    yield store_path


def test_first_tap_creates_row(isolated_store):
    response = client.post("/feedback", json={"item_id": "word-1", "result": "understood"})
    assert response.status_code == 200
    assert response.json() == {"understood": 1, "not_this": 0}


def test_increment_persists(isolated_store):
    client.post("/feedback", json={"item_id": "word-2", "result": "understood"})
    client.post("/feedback", json={"item_id": "word-2", "result": "understood"})
    response = client.post("/feedback", json={"item_id": "word-2", "result": "not_this"})
    assert response.status_code == 200
    assert response.json() == {"understood": 2, "not_this": 1}


def test_invalid_result_returns_400(isolated_store):
    response = client.post("/feedback", json={"item_id": "word-3", "result": "maybe"})
    assert response.status_code == 400
    assert client.get("/feedback/word-3").json() == {"understood": 0, "not_this": 0}


def test_missing_item_id_returns_400(isolated_store):
    response = client.post("/feedback", json={"result": "understood"})
    assert response.status_code == 400


def test_empty_item_id_returns_400(isolated_store):
    response = client.post("/feedback", json={"item_id": "", "result": "understood"})
    assert response.status_code == 400


def test_unknown_item_id_returns_zero_zero(isolated_store):
    response = client.get("/feedback/never-seen")
    assert response.status_code == 200
    assert response.json() == {"understood": 0, "not_this": 0}


def test_retrieve_after_restart(isolated_store):
    client.post("/feedback", json={"item_id": "word-4", "result": "understood"})
    import app.feedback as feedback_module

    fresh_counts = feedback_module.get_counts("word-4")
    assert fresh_counts == {"understood": 1, "not_this": 0}


def test_offset_applied_when_enabled(isolated_store, monkeypatch):
    monkeypatch.setenv("FEEDBACK_OFFSET_MODE", "true")
    monkeypatch.setenv("FEEDBACK_OFFSET_UNDERSTOOD", "10")
    monkeypatch.setenv("FEEDBACK_OFFSET_NOT_THIS", "4")
    client.post("/feedback", json={"item_id": "word-5", "result": "understood"})
    response = client.get("/feedback/word-5")
    assert response.json() == {"understood": 11, "not_this": 4}


class _FakeCursor:
    def __init__(self, store):
        self._store = store
        self._last_result = None

    def execute(self, query, params=None):
        if "CREATE TABLE" in query:
            return
        if "INSERT INTO" in query:
            item_id = params[0]
            column = "understood" if "understood" in query.split("VALUES")[0] else "not_this"
            current = self._store.setdefault(item_id, {"understood": 0, "not_this": 0})
            current[column] += 1
            self._last_result = (current["understood"], current["not_this"])
        elif "SELECT" in query:
            item_id = params[0]
            row = self._store.get(item_id)
            self._last_result = (row["understood"], row["not_this"]) if row else None

    def fetchone(self):
        return self._last_result

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class _FakeConnection:
    def __init__(self, store):
        self._store = store

    def cursor(self):
        return _FakeCursor(self._store)

    def commit(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def test_postgres_path_records_and_reads_feedback(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://fake/db")
    import app.feedback as feedback_module

    feedback_module._pg_initialized = False
    store = {}
    monkeypatch.setattr(feedback_module, "_get_pg_connection", lambda: _FakeConnection(store))

    response = client.post("/feedback", json={"item_id": "pg-word", "result": "understood"})
    assert response.status_code == 200
    assert response.json() == {"understood": 1, "not_this": 0}

    response = client.get("/feedback/pg-word")
    assert response.json() == {"understood": 1, "not_this": 0}
