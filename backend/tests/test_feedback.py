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
