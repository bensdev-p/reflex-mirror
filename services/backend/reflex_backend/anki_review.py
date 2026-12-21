"""Runs review sessions inside Anki's own reviewer.

Anki picks every card and does all the scheduling. Reflex shows what Anki shows and passes
the ratings back, and it never opens the collection file itself.

Reflex only works in one named Anki profile. Every request starts in `_open`, which checks
the name and then ties the rest of the request to that open collection, so switching
profiles halfway through makes the request fail instead of reaching the wrong one.

A session starts only when Anki has a backup. It syncs with AnkiWeb first and again at the
end, if the profile is signed in. When Anki asks which copy of the cards should replace the
other, Reflex never answers. That choice is made in Anki's window.
"""

import base64
import threading
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

from .anki_connect import AnkiConnect, AnkiError

# Anki wraps numbers in invisible text-direction marks.
_MARKS = dict.fromkeys(map(ord, "\u2068\u2069"))

# Someone is standing at the mirror, so a slow connection must not hold up the cards.
SYNC_SECONDS = 20
# How long Anki gets to stop a sync that ran out of time.
CANCEL_SECONDS = 10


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
    # How many of the answers have reached AnkiWeb. Anki can't undo those.
    synced: int = 0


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
        self._syncing = False
        # Anki is showing the question that only a person may answer.
        self._choosing = False
        self._last_sync: dict | None = None

    def _open(self) -> str:
        """Returns Anki's id for the open collection, or raises if it is not the allowed one."""
        try:
            collection = self._anki.call("collection.get")
        except AnkiError as error:
            if error.kind == "collectionUnavailable":
                raise AnkiError("noProfile", "No profile is open in Anki.") from error
            if error.kind == "busy" and self._choosing:
                raise AnkiError("syncChoice", "Anki is asking which cards to keep.") from error
            raise
        self._choosing = False
        if collection["profile"] != self.profile:
            raise AnkiError("wrongProfile", f"Reflex only uses the Anki profile named {self.profile}.")
        return collection["session"]

    def status(self) -> dict:
        try:
            if self._newest_backup(self._open()) is None:
                raise AnkiError("noBackup", "Anki hasn't made a backup of this profile yet.")
        except AnkiError as error:
            # Anki turns requests away during a sync. Ours ends by itself.
            if not (error.kind == "busy" and self._syncing):
                return {"state": error.kind, "message": str(error), "profile": self.profile}
        return {"state": "ready", "message": "", "profile": self.profile}

    def safety(self) -> dict:
        """When Anki last made a backup, and how the last sync went."""
        with self._lock:
            backup = self._newest_backup(self._open())
            return {"backup": backup and backup.isoformat(), "sync": self._last_sync}

    def decks(self) -> list[dict]:
        """Top-level decks. Their counts include the decks inside them."""
        with self._lock:
            return self._decks()

    def _decks(self) -> list[dict]:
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
        with self._lock:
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
            backup_warning = self._check_backup(session)
            sync = self._sync(session)
            if sync["state"] == "choice":
                raise AnkiError("syncChoice", "Anki is asking which cards to keep.")
            # A sync can replace the collection.
            session = self._open()
            names = {deck["id"]: deck["name"] for deck in self._anki.call("decks.list", session=session)}
            if deck_id not in names:
                raise AnkiError("notFound", "That deck is no longer in Anki.")
            self._session = ReviewSession(deck_id, names[deck_id], limit)
            self._pending = None
            # Leaving first makes Anki build a fresh queue.
            self._reload(session)
            warning = "Couldn't sync. Your reviews will sync later." if sync["state"] == "failed" else backup_warning
            return {**self._current(session), "warning": warning}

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
            if len(review.answers) <= review.synced:
                raise AnkiError("conflict", "Synced reviews can't be undone.")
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

    def end(self) -> dict:
        """Closes the session and reports how the sync went."""
        with self._lock:
            try:
                return self._leave()
            finally:
                self._session = None
                self._pending = None

    def step_away(self) -> dict | None:
        """Syncs an unfinished session, so other devices see its reviews. It can still be resumed."""
        with self._lock:
            review = self._session
            if review is None or len(review.answers) == review.synced:
                return None
            return self._leave()

    def _leave(self) -> dict:
        session = self._open()
        self._settle(session)
        result = self._sync(session)
        if self._session and result["state"] == "synced":
            self._session.synced = len(self._session.answers)
        return result

    def _sync(self, session: str) -> dict:
        """Syncs the cards through Anki. Anki syncs images and sounds by itself in the background."""
        self._anki.run("application.navigate", view="deckBrowser", session=session)
        self._syncing = True
        try:
            state, message = self._run_sync(session)
        finally:
            self._syncing = False
        self._choosing = state == "choice"
        self._last_sync = {
            "state": state,
            "message": message.translate(_MARKS),
            "at": datetime.now().astimezone().isoformat(),
        }
        return self._last_sync

    def _run_sync(self, session: str) -> tuple[str, str]:
        try:
            operation = self._anki.call("collection.sync", includeMedia=False, session=session)
        except AnkiError as error:
            if error.kind == "authenticationRequired":
                return "off", ""
            if error.kind in ("busy", "editorConflict"):
                return "failed", str(error)
            raise
        deadline = time.monotonic() + SYNC_SECONDS
        cancelled = False
        while True:
            progress = self._anki.call("operations.get", operationId=operation["operationId"])
            state = progress["state"]
            if state == "succeeded":
                return "synced", ""
            if state == "waitingForUser":
                return "choice", ""
            if state in ("failed", "cancelled"):
                error = progress["error"]
                if (error.get("data") or {}).get("type") == "authenticationRequired":
                    return "off", ""
                return "failed", "AnkiWeb took too long." if cancelled else error["message"]
            if time.monotonic() > deadline:
                if cancelled:
                    raise AnkiError("busy", "Anki is still syncing.")
                try:
                    self._anki.call("operations.cancel", operationId=operation["operationId"])
                except AnkiError as error:
                    # It may have finished in the meantime. The next look tells.
                    if error.kind != "unsupportedCapability":
                        raise
                cancelled = True
                deadline = time.monotonic() + CANCEL_SECONDS
            time.sleep(0.05)

    def _newest_backup(self, session: str) -> datetime | None:
        """Only looks at the names and dates of the files. Anki makes and removes them."""
        media = self._anki.call("media.getDirectory", session=session)["path"]
        files = [file.stat() for file in (Path(media).parent / "backups").glob("*.colpkg")]
        times = [file.st_mtime for file in files if file.st_size]
        return datetime.fromtimestamp(max(times)).astimezone() if times else None

    def _check_backup(self, session: str) -> str | None:
        """Refuses to go on without a backup. Returns a warning if the newest one is old.

        Anki makes a backup about half an hour after a change, and when it closes. AnkiConnect
        has no way to ask for one.
        """
        backup = self._newest_backup(session)
        if backup is None:
            raise AnkiError("noBackup", "Anki hasn't made a backup of this profile yet.")
        today = self._anki.call("statistics.getToday", session=session)["day"]
        days = self._anki.call("statistics.getReviewDays", session=session)
        last = max((day["day"] for day in days if day["count"] and day["day"] < today), default=None)
        if last and backup.date().isoformat() < last:
            return f"Anki's last backup is from {backup:%b} {backup.day}."
        return None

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
