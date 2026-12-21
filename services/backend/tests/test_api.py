import pytest
from fastapi.testclient import TestClient

from reflex_backend.main import create_app


@pytest.fixture
def client(tmp_path):
    return TestClient(
        create_app(db_path=tmp_path / "test.db", web_dir=tmp_path / "none"),
        base_url="http://127.0.0.1",
    )


def review(client, id="review-0001", rating="good"):
    return client.post("/api/reviews", json={"id": id, "cardId": "n1", "rating": rating})


def completed(client):
    return client.get("/api/progress").json()["completed"]


def test_every_card_belongs_to_a_deck(client):
    data = client.get("/api/sample").json()
    decks = {d["id"] for d in data["decks"]}
    assert len(data["cards"]) == 25
    assert len({c["id"] for c in data["cards"]}) == 25
    assert all(c["deck"] in decks for c in data["cards"])


def test_review_counts_once_even_if_sent_twice(client):
    before = completed(client)
    assert review(client).status_code == 204
    assert review(client).status_code == 204
    assert completed(client) == before + 1


def test_undo_removes_review(client):
    before = completed(client)
    review(client)
    client.delete("/api/reviews/review-0001")
    assert completed(client) == before


def test_again_does_not_count_toward_goal(client):
    before = completed(client)
    review(client, rating="again")
    assert completed(client) == before


def test_unknown_rating_is_rejected(client):
    assert review(client, rating="perfect").status_code == 422


def test_settings_persist_and_validate(client):
    settings = client.get("/api/settings").json()
    assert settings["goal"] == 100
    assert client.put("/api/settings", json={**settings, "goal": 60}).status_code == 200
    assert client.get("/api/settings").json()["goal"] == 60
    assert client.put("/api/settings", json={**settings, "goal": 0}).status_code == 422


def test_other_websites_cannot_send_commands(client):
    body = {"id": "review-0001", "cardId": "n1", "rating": "good"}
    away = {"Origin": "https://example.com"}
    assert client.post("/api/reviews", json=body, headers=away).status_code == 403
    assert client.get("/api/health", headers={"Host": "example.com"}).status_code == 400
    home = {"Origin": "http://127.0.0.1:5173"}
    assert client.post("/api/reviews", json=body, headers=home).status_code == 204
