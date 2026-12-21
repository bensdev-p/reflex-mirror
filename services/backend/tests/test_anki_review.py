"""Tests against a stand-in for Anki that copies the behavior seen in Anki 26.11."""

import pytest
from fastapi.testclient import TestClient

from reflex_backend.anki_connect import AnkiError
from reflex_backend.anki_review import AnkiReview
from reflex_backend.main import create_app


class FakeAnki:
    def __init__(self, cards=5, profile="Reflex Test"):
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


@pytest.fixture
def fake():
    return FakeAnki()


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
