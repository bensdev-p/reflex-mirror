"""Runs review sessions inside Anki's own reviewer.

Anki picks every card and does all the scheduling. Reflex shows what Anki shows and passes
the ratings back, and it never opens the collection file itself.

Reflex only works in one named Anki profile. Every request starts in `_open`, which checks
the name and then ties the rest of the request to that open collection, so switching
profiles halfway through makes the request fail instead of reaching the wrong one.
"""

import base64
import threading
from dataclasses import dataclass, field
from datetime import date, timedelta

from .anki_connect import AnkiConnect, AnkiError

# Anki wraps numbers in invisible text-direction marks.
_MARKS = dict.fromkeys(map(ord, "\u2068\u2069"))


@dataclass
class Answer:
    id: str
    card_id: str
    review_id: str


@dataclass
class ReviewSession:
    deck_id: str
    deck_name: str
    limit: int | None
    answers: list[Answer] = field(default_factory=list)


@dataclass
class Pending:
    """A rating sent to Anki whose result has not been seen yet."""

    id: str
    card_id: str
    review_before: str | None


class AnkiReview:
    def __init__(self, anki: AnkiConnect, profile: str):
        self._anki = anki
        self.profile = profile
        self._lock = threading.Lock()
        self._session: ReviewSession | None = None
        self._pending: Pending | None = None

    def _open(self) -> str:
        """Returns Anki's id for the open collection, or raises if it is not the allowed one."""
        try:
            collection = self._anki.call("collection.get")
        except AnkiError as error:
            if error.kind == "collectionUnavailable":
                raise AnkiError("noProfile", "No profile is open in Anki.") from error
            raise
        if collection["profile"] != self.profile:
            raise AnkiError("wrongProfile", f"Reflex only uses the Anki profile named {self.profile}.")
        return collection["session"]

    def status(self) -> dict:
        try:
            self._open()
        except AnkiError as error:
            return {"state": error.kind, "message": str(error), "profile": self.profile}
        return {"state": "ready", "message": "", "profile": self.profile}

    def decks(self) -> list[dict]:
        """Top-level decks. Their counts include the decks inside them."""
        session = self._open()
        decks = []
        for deck in self._anki.call("decks.list", session=session):
            if "::" in deck["name"] or deck["kind"] != "normal":
                continue
            try:
                counts = self._anki.call("decks.getCounts", deck={"id": deck["id"]}, session=session)
            except AnkiError as error:
                if error.kind != "notFound":
                    raise
                # Anki lists an empty Default deck but has no counts for it.
                continue
            due = counts["new"] + counts["learning"] + counts["review"]
            if due:
                decks.append({"id": deck["id"], "name": deck["name"], "due": due})
        return sorted(decks, key=lambda deck: -deck["due"])

    def progress(self) -> dict:
        """Today's reviews and the six days before, using the day boundary set in Anki."""
        session = self._open()
        today = self._anki.call("statistics.getToday", session=session)
        history = {
            day["day"]: day["count"]
            for day in self._anki.call("statistics.getReviewDays", session=session)
        }
        last = date.fromisoformat(today["day"])
        previous = [history.get((last - timedelta(days=n)).isoformat(), 0) for n in range(6, 0, -1)]
        return {"completed": today["count"], "previousDays": previous}

    def media(self, filename: str) -> bytes:
        file = self._anki.call("media.get", filename=filename, session=self._open())
        return base64.b64decode(file["data"])

    def start(self, deck_id: str, limit: int | None) -> dict:
        with self._lock:
            session = self._open()
            names = {deck["id"]: deck["name"] for deck in self._anki.call("decks.list", session=session)}
            if deck_id not in names:
                raise AnkiError("notFound", "That deck is no longer in Anki.")
            self._session = ReviewSession(deck_id, names[deck_id], limit)
            self._pending = None
            # Leaving first makes Anki build a fresh queue.
            self._reload(session)
            return self._current(session)

    def current(self) -> dict | None:
        with self._lock:
            if self._session is None:
                return None
            session = self._open()
            self._settle(session)
            try:
                return self._current(session)
            except AnkiError as error:
                if error.kind == "noSession":
                    return None
                raise

    def reveal(self, card_id: str) -> dict:
        with self._lock:
            session = self._open()
            state = self._expect(session, card_id)
            if state["side"] == "question":
                self._anki.call("reviewer.showAnswer", stateToken=state["stateToken"], session=session)
            return self._current(session)

    def answer(self, answer_id: str, card_id: str, rating: str) -> dict:
        """Rates the card on screen. Sending the same `answer_id` again never rates twice."""
        with self._lock:
            session = self._open()
            self._settle(session)
            review = self._require_session()
            if any(answer.id == answer_id for answer in review.answers):
                return self._current(session)
            state = self._expect(session, card_id)
            if state["side"] != "answer":
                raise AnkiError("conflict", "The answer isn't showing in Anki.")
            self._pending = Pending(answer_id, card_id, self._latest_review(session, card_id))
            try:
                result = self._anki.run(
                    "reviewer.answer", stateToken=state["stateToken"], rating=rating, session=session
                )
            except AnkiError as error:
                if error.kind != "offline":
                    self._pending = None
                raise
            self._pending = None
            review.answers.append(Answer(answer_id, card_id, result["reviewId"]))
            return self._current(session)

    def undo(self) -> dict:
        with self._lock:
            session = self._open()
            self._settle(session)
            review = self._require_session()
            if not review.answers:
                raise AnkiError("conflict", "There is nothing to undo in this session.")
            last = review.answers[-1]
            if self._latest_review(session, last.card_id) != last.review_id:
                raise AnkiError("conflict", "That card changed in Anki, so it can't be undone here.")
            self._anki.run("collection.undo", session=session)
            if self._latest_review(session, last.card_id) == last.review_id:
                raise AnkiError("conflict", "Anki undid something else. Check Anki before going on.")
            review.answers.pop()
            # Anki leaves the old card up while its window is in the background.
            self._reload(session)
            return self._current(session)

    def restart_timer(self) -> None:
        """Starts the card's clock again after a pause, so Anki doesn't record the break."""
        self._for_card("reviewer.startTimer")

    def play_audio(self) -> None:
        self._for_card("reviewer.playAudio")

    def end(self) -> None:
        with self._lock:
            self._session = None
            self._pending = None
            self._anki.run("application.navigate", view="deckBrowser", session=self._open())

    def _for_card(self, method: str) -> None:
        with self._lock:
            session = self._open()
            state = self._anki.call("reviewer.get", session=session)
            if state["active"]:
                self._anki.call(method, stateToken=state["stateToken"], session=session)

    def _require_session(self) -> ReviewSession:
        if self._session is None:
            raise AnkiError("noSession", "This review has ended.")
        return self._session

    def _reload(self, session: str) -> None:
        self._anki.run("application.navigate", view="deckBrowser", session=session)
        deck = {"id": self._require_session().deck_id}
        try:
            self._anki.run("application.navigate", view="review", deck=deck, session=session)
        except AnkiError as error:
            if error.kind != "notFound":
                raise
            # The deck was deleted, or another collection was opened under the same name.
            self._session = None
            raise AnkiError("noSession", "That deck is no longer in Anki.") from error

    def _latest_review(self, session: str, card_id: str) -> str | None:
        return self._anki.call("reviews.getLatestId", cardIds=[card_id], session=session)["id"]

    def _settle(self, session: str) -> None:
        """Finds out whether a rating that lost its reply reached Anki."""
        pending = self._pending
        if pending is None:
            return
        latest = self._latest_review(session, pending.card_id)
        if latest and latest != pending.review_before:
            self._require_session().answers.append(Answer(pending.id, pending.card_id, latest))
        self._pending = None

    def _expect(self, session: str, card_id: str) -> dict:
        self._require_session()
        state = self._anki.call("reviewer.get", session=session)
        if not state["active"] or state["card"]["id"] != card_id:
            raise AnkiError("conflict", "Anki has moved to another card.")
        return state

    def _in_deck(self, state: dict) -> bool:
        if not state["active"]:
            return False
        name = self._require_session().deck_name
        current = state["card"]["deck"]["name"]
        return current == name or current.startswith(f"{name}::")

    def _current(self, session: str) -> dict:
        review = self._require_session()
        reviewed = len(review.answers)
        result = {"deck": review.deck_name, "limit": review.limit, "reviewed": reviewed, "card": None}
        if review.limit is not None and reviewed >= review.limit:
            return result
        state = self._anki.call("reviewer.get", session=session)
        if not self._in_deck(state):
            # Someone may have used the Anki window. Ask for the deck once more before
            # deciding that it is finished.
            self._reload(session)
            state = self._anki.call("reviewer.get", session=session)
            if not self._in_deck(state):
                return result
        rendered = state["rendered"]
        shown = state["side"] == "answer"
        result["card"] = {
            "id": state["card"]["id"],
            "deck": state["card"]["deck"]["name"].split("::")[-1],
            "template": state["card"]["templateIndex"] + 1,
            "revealed": shown,
            "html": rendered["answerHtml" if shown else "questionHtml"],
            "ratings": [
                {"rating": answer["rating"], "interval": answer["label"].translate(_MARKS)}
                for answer in state["answers"]
            ],
        }
        return result
