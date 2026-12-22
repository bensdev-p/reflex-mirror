"""Tests against a stand-in for Anki that copies the behavior seen in Anki 26.11."""

import os
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from reflex_backend import anki_review
from reflex_backend.anki_connect import AnkiError
from reflex_backend.anki_review import AnkiReview
from reflex_backend.main import create_app


class FakeAnki:
    def __init__(self, folder, cards=5, profile="Reflex Test"):
        self.folder = folder
        self.sync_states = [{"state": "failed", "error": {"data": {"type": "authenticationRequired"}}}]
        self.synced = []  # How many ratings Anki held at each sync.
        self.review_days = []
        self.profile = profile
        self.queue = [str(100 + n) for n in range(cards)]
        self.log = []  # (review id, card id, rating)
        self.shown = None
        self.side = "none"
        self.calls = []
        self.lose_next_reply = False
        self.next_review = 1

    def call(self, method, **params):
        self.calls.append(method)
        return getattr(self, method.replace(".", "_"))(**params)

    run = call

    def collection_get(self):
        return {"profile": self.profile, "session": f"session-{self.profile}", "scheduler": "fsrs"}

    def _check(self, session):
        if session != f"session-{self.profile}":
            raise AnkiError("staleSession", "The collection session changed.")

    def media_getDirectory(self, session):
        self._check(session)
        return {"path": str(self.folder / "collection.media")}

    def statistics_getToday(self, session):
        return {"day": "2026-12-21", "count": len(self.log)}

    def statistics_getReviewDays(self, session):
        return self.review_days

    def collection_sync(self, includeMedia, session):
        self._check(session)
        assert self.shown is None, "Anki must leave the reviewer before a sync"
        self.synced.append(len(self.log))
        self.progress = iter(self.sync_states)
        return {"operationId": "sync"}

    def operations_get(self, operationId):
        self.operation = next(self.progress, None) or self.operation
        return self.operation

    def operations_cancel(self, operationId):
        self.progress = iter([{"state": "cancelled", "error": {"message": "Interrupted"}}])

    def decks_list(self, session):
        self._check(session)
        return [
            {"id": "1", "name": "Default", "kind": "normal"},
            {"id": "2", "name": "Step 1", "kind": "normal"},
            {"id": "3", "name": "Step 1::Neuro", "kind": "normal"},
        ]

    def decks_getCounts(self, deck, session):
        if deck["id"] == "1":
            # Anki leaves an empty Default deck out of its deck tree.
            raise AnkiError("notFound", "Deck counts unavailable.")
        due = len(self.queue) if deck["id"] == "2" else 0
        return {"new": due, "learning": 0, "review": 0, "total": due}

    def application_navigate(self, view, session, deck=None):
        self._check(session)
        if deck and deck["id"] not in [d["id"] for d in self.decks_list(session)]:
            raise AnkiError("notFound", "Deck not found.")
        if view == "review" and self.shown is None:
            self._next()
        elif view != "review":
            self.shown, self.side = None, "none"

    def _next(self):
        self.shown = self.queue[0] if self.queue else None
        self.side = "question" if self.queue else "none"

    def reviewer_get(self, session):
        self._check(session)
        if self.shown is None:
            return {"active": False, "side": "none", "card": None, "rendered": None, "answers": [], "stateToken": None}
        return {
            "active": True,
            "side": self.side,
            "stateToken": f"{self.shown}-{len(self.log)}",
            "card": {"id": self.shown, "deck": {"id": "3", "name": "Step 1::Neuro"}, "templateIndex": 0},
            "rendered": {"questionHtml": f"Q{self.shown}", "answerHtml": f"A{self.shown}", "css": ""},
            "answers": [{"rating": "good", "label": "<\u206810\u2069m"}],
        }

    def reviewer_showAnswer(self, stateToken, session):
        self.side = "answer"

    def reviewer_answer(self, stateToken, rating, session):
        self._check(session)
        card = self.queue.pop(0)
        review = str(self.next_review)
        self.next_review += 1
        self.log.append((review, card, rating))
        self._next()
        if self.lose_next_reply:
            self.lose_next_reply = False
            raise AnkiError("offline", "Anki isn't answering.")
        return {"cardId": card, "reviewId": review}

    def reviews_getLatestId(self, cardIds, session):
        ids = [review for review, card, _ in self.log if card in cardIds]
        return {"id": ids[-1] if ids else None}

    def collection_undo(self, session):
        # Like the real reviewer in the background, `shown` stays on the old card.
        _, card, _ = self.log.pop()
        self.queue.insert(0, card)
        return {"label": "Answer Card", "changed": True}


def make_backup(folder, day):
    (folder / "backups").mkdir(exist_ok=True)
    file = folder / "backups" / f"backup-{day}.colpkg"
    file.write_bytes(b"x")
    noon = datetime.fromisoformat(f"{day}T12:00").timestamp()
    os.utime(file, (noon, noon))
    return file


@pytest.fixture
def fake(tmp_path):
    make_backup(tmp_path, "2026-12-21")
    return FakeAnki(tmp_path)


@pytest.fixture
def review(fake):
    return AnkiReview(fake, "Reflex Test")


def rate(review, n=1, rating="good"):
    for _ in range(n):
        state = review.current()
        card = state["card"]["id"]
        review.reveal(card)
        state = review.answer(f"answer-{card}-{len(review._session.answers)}", card, rating)
    return state


def test_only_the_named_profile_is_used(fake, review):
    fake.profile = "Main"
    assert review.status()["state"] == "wrongProfile"
    for action in (
        review.decks,
        review.progress,
        lambda: review.media("a.png"),
        lambda: review.start("2", None),
        lambda: review.reveal("100"),
        lambda: review.answer("answer-1", "100", "good"),
        review.undo,
        review.play_audio,
        review.safety,
        review.end,
    ):
        with pytest.raises(AnkiError) as error:
            action()
        assert error.value.kind == "wrongProfile"
    assert set(fake.calls) == {"collection.get"}


def test_switching_profiles_mid_session_blocks_the_rating(fake, review):
    review.start("2", None)
    review.reveal("100")
    fake.profile = "Main"
    with pytest.raises(AnkiError):
        review.answer("answer-1", "100", "good")
    assert fake.log == []


def test_decks_show_top_level_decks_with_cards_due(review):
    assert review.decks() == [{"id": "2", "name": "Step 1", "due": 5}]


def test_session_stops_at_its_limit(fake, review):
    review.start("2", 2)
    state = rate(review, 2)
    assert state["reviewed"] == 2
    assert state["card"] is None
    assert len(fake.log) == 2


def test_finishing_the_deck_ends_the_session(review):
    review.start("2", None)
    assert rate(review, 5)["card"] is None


def test_answer_needs_the_answer_side_and_the_card_on_screen(fake, review):
    review.start("2", None)
    with pytest.raises(AnkiError, match="isn't showing"):
        review.answer("answer-1", "100", "good")
    with pytest.raises(AnkiError, match="another card"):
        review.answer("answer-1", "101", "good")
    assert fake.log == []


def test_repeated_request_rates_once(fake, review):
    review.start("2", None)
    review.reveal("100")
    review.answer("answer-1", "100", "good")
    assert review.answer("answer-1", "100", "good")["reviewed"] == 1
    assert len(fake.log) == 1


def test_rating_that_lost_its_reply_is_found_again(fake, review):
    review.start("2", None)
    review.reveal("100")
    fake.lose_next_reply = True
    with pytest.raises(AnkiError):
        review.answer("answer-1", "100", "good")
    assert review.answer("answer-1", "100", "good")["reviewed"] == 1
    assert len(fake.log) == 1
    review.undo()
    assert fake.log == []


def test_undo_brings_back_the_right_card(fake, review):
    review.start("2", None)
    rate(review, 2)
    state = review.undo()
    assert (state["card"]["id"], state["reviewed"]) == ("101", 1)
    assert review.undo()["card"]["id"] == "100"
    with pytest.raises(AnkiError, match="nothing to undo"):
        review.undo()


def test_undo_leaves_newer_changes_in_anki_alone(fake, review):
    review.start("2", None)
    rate(review)
    fake.log.append(("99", "100", "easy"))
    with pytest.raises(AnkiError, match="changed in Anki"):
        review.undo()
    assert len(fake.log) == 2


def test_deleted_deck_ends_the_session(fake, review):
    review.start("2", None)
    fake.decks_list = lambda session: []
    fake.shown = None
    assert review.current() is None
    assert review.current() is None


def test_errors_reach_the_interface(tmp_path, fake, review):
    client = TestClient(
        create_app(db_path=tmp_path / "t.db", web_dir=tmp_path / "none", anki=review),
        base_url="http://127.0.0.1",
    )
    assert client.get("/api/anki/review").json() is None
    card = client.post("/api/anki/review", json={"deck": "2", "limit": 10}).json()["card"]
    assert card["ratings"] == [{"rating": "good", "interval": "<10m"}]
    wrong = client.post("/api/anki/review/reveal", json={"cardId": "555"})
    assert (wrong.status_code, wrong.json()["error"]) == (409, "conflict")
    fake.profile = "Main"
    blocked = client.get("/api/anki/decks")
    assert (blocked.status_code, blocked.json()["error"]) == (503, "wrongProfile")


def test_no_review_starts_without_a_backup(tmp_path, fake, review):
    (tmp_path / "backups" / "backup-2026-12-21.colpkg").write_bytes(b"")
    assert review.status()["state"] == "noBackup"
    with pytest.raises(AnkiError) as error:
        review.start("2", None)
    assert error.value.kind == "noBackup"
    assert fake.synced == []


def test_an_old_backup_is_mentioned(tmp_path, fake, review):
    fake.review_days = [{"day": "2026-12-20", "count": 3}, {"day": "2026-12-21", "count": 3}]
    assert review.start("2", None)["warning"] is None
    (tmp_path / "backups" / "backup-2026-12-21.colpkg").unlink()
    make_backup(tmp_path, "2026-12-03")
    assert review.start("2", None)["warning"] == "Anki's last backup is from Dec 3."


def test_a_profile_that_is_not_signed_in_just_reviews(review):
    assert review.start("2", None)["warning"] is None
    assert review.end()["state"] == "off"


def test_a_session_syncs_before_and_after(fake, review):
    fake.sync_states = [{"state": "running"}, {"state": "succeeded"}]
    review.start("2", 2)
    rate(review, 2)
    assert review.end()["state"] == "synced"
    assert fake.synced == [0, 2]
    assert review.safety()["sync"]["state"] == "synced"


def test_a_failed_sync_does_not_stop_the_review(fake, review):
    fake.sync_states = [{"state": "failed", "error": {"message": "No network", "data": {"type": "ioError"}}}]
    state = review.start("2", None)
    assert state["card"] and "sync later" in state["warning"]


def test_a_slow_sync_is_stopped(monkeypatch, fake, review):
    monkeypatch.setattr(anki_review, "SYNC_SECONDS", 0)
    fake.sync_states = [{"state": "running"}]
    assert review.start("2", None)["card"]
    assert "operations.cancel" in fake.calls
    assert review.safety()["sync"]["message"] == "AnkiWeb took too long."


def test_reflex_never_chooses_which_cards_to_keep(monkeypatch, fake, review):
    fake.sync_states = [{"state": "waitingForUser"}]
    with pytest.raises(AnkiError) as error:
        review.start("2", None)
    assert error.value.kind == "syncChoice"
    assert "operations.cancel" not in fake.calls and fake.shown is None

    # Anki turns everything away until someone answers.
    answered = fake.collection_get
    def busy():
        raise AnkiError("busy", "Collection lifecycle operation is active.")
    monkeypatch.setattr(fake, "collection_get", busy)
    assert review.status()["state"] == "syncChoice"
    monkeypatch.setattr(fake, "collection_get", answered)
    assert review.status()["state"] == "ready"


def test_stepping_away_syncs_and_keeps_the_place(fake, review):
    fake.sync_states = [{"state": "succeeded"}]
    review.start("2", None)
    assert review.step_away() is None
    rate(review, 2)
    assert review.step_away()["state"] == "synced"
    assert review.step_away() is None
    assert fake.synced == [0, 2]
    state = review.current()
    assert (state["card"]["id"], state["reviewed"]) == ("102", 2)
    with pytest.raises(AnkiError, match="Synced"):
        review.undo()
    rate(review)
    assert review.undo()["reviewed"] == 2
