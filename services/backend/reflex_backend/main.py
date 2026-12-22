import json
import mimetypes
import os
from datetime import date
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import FastAPI, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .anki_connect import AnkiConnect, AnkiError
from .anki_review import AnkiReview
from .db import Database
from .voice import VoiceModel

REPO = Path(__file__).resolve().parents[3]
LOCAL_HOSTS = ["127.0.0.1", "localhost"]
Rating = Literal["again", "hard", "good", "easy"]


class Settings(BaseModel):
    goal: int = Field(100, ge=10, le=1000)
    ambientAfterSeconds: int = Field(120, ge=15, le=3600)
    sleepAfterMinutes: int = Field(10, ge=1, le=240)
    use24Hour: bool = False
    cards: Literal["sample", "anki"] = "sample"
    cardColors: Literal["mirror", "deck"] = "mirror"
    cardZoom: float = Field(2.2, ge=1, le=4)
    voice: bool = False


class Review(BaseModel):
    # The client creates the id, so a retried request cannot count twice.
    id: str = Field(min_length=8, max_length=64)
    cardId: str = Field(max_length=64)
    rating: Rating


class StartReview(BaseModel):
    deck: str = Field(pattern=r"^\d+$")
    limit: int | None = Field(None, ge=1, le=1000)


class CardOnScreen(BaseModel):
    cardId: str = Field(pattern=r"^\d+$")


class RateCard(CardOnScreen):
    # The interface makes the id, so a repeated request cannot rate twice.
    id: str = Field(min_length=8, max_length=64)
    rating: Rating


def create_app(
    db_path: Path | None = None,
    content_dir: Path = REPO / "content",
    web_dir: Path = REPO / "apps" / "mirror" / "dist",
    anki: AnkiReview | None = None,
    voice: VoiceModel | None = None,
) -> FastAPI:
    app = FastAPI(title="Reflex")
    db = Database(db_path or Path(os.environ.get("REFLEX_DB", REPO / "data" / "reflex.db")))
    anki = anki or AnkiReview(
        AnkiConnect(key=os.environ.get("REFLEX_ANKI_KEY")),
        profile=os.environ.get("REFLEX_ANKI_PROFILE", "Reflex Test"),
    )
    voice = voice or VoiceModel(REPO / "data" / "voice")
    sample = json.loads((content_dir / "mock" / "cards.json").read_text(encoding="utf-8"))
    today = json.loads((content_dir / "mock" / "today.json").read_text(encoding="utf-8"))

    # Other websites open in the same browser must not be able to rate cards.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL_HOSTS)

    @app.middleware("http")
    async def only_local_pages(request: Request, call_next):
        origin = request.headers.get("origin")
        if origin and request.method != "GET" and urlsplit(origin).hostname not in LOCAL_HOSTS:
            return JSONResponse({"error": "forbidden"}, status_code=403)
        return await call_next(request)

    @app.exception_handler(AnkiError)
    def anki_failed(_: Request, error: AnkiError) -> JSONResponse:
        status = {"conflict": 409, "invalidState": 409, "noSession": 409, "notFound": 404}
        return JSONResponse(
            {"error": error.kind, "message": str(error)}, status_code=status.get(error.kind, 503)
        )

    def settings() -> Settings:
        with db.connect() as conn:
            row = conn.execute("SELECT json FROM settings WHERE id = 1").fetchone()
        return Settings.model_validate_json(row[0]) if row else Settings()

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    @app.get("/api/weather")
    def weather() -> dict:
        return today["weather"]

    @app.get("/api/calendar")
    def calendar() -> dict:
        return today["calendar"]

    @app.get("/api/sample")
    def sample_cards() -> dict:
        return sample

    @app.get("/api/anki/status")
    def anki_status() -> dict:
        return anki.status()

    @app.get("/api/anki/safety")
    def anki_safety() -> dict:
        return anki.safety()

    @app.get("/api/anki/decks")
    def anki_decks() -> list[dict]:
        return anki.decks()

    @app.post("/api/anki/review")
    def start_review(body: StartReview) -> dict:
        return anki.start(body.deck, body.limit)

    @app.get("/api/anki/review")
    def current_review() -> dict | None:
        return anki.current()

    @app.delete("/api/anki/review")
    def end_review() -> dict:
        return anki.end()

    @app.post("/api/anki/review/away")
    def step_away() -> dict | None:
        return anki.step_away()

    @app.post("/api/anki/review/reveal")
    def reveal(body: CardOnScreen) -> dict:
        return anki.reveal(body.cardId)

    @app.post("/api/anki/review/answer")
    def answer(body: RateCard) -> dict:
        return anki.answer(body.id, body.cardId, body.rating)

    @app.post("/api/anki/review/undo")
    def undo() -> dict:
        return anki.undo()

    @app.post("/api/anki/review/timer", status_code=204)
    def restart_timer() -> None:
        anki.restart_timer()

    @app.post("/api/anki/review/audio", status_code=204)
    def play_audio() -> None:
        anki.play_audio()

    @app.get("/api/anki/media/{filename}")
    def media(filename: str) -> Response:
        return Response(
            anki.media(filename),
            media_type=mimetypes.guess_type(filename)[0] or "application/octet-stream",
            # Media comes from shared decks, so it must never run as a page of ours.
            headers={
                "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, max-age=300",
            },
        )

    @app.get("/api/progress")
    def progress() -> dict:
        if settings().cards == "anki":
            return anki.progress()
        with db.connect() as conn:
            (count,) = conn.execute(
                "SELECT COUNT(*) FROM reviews WHERE day = ? AND rating != 'again'",
                (date.today().isoformat(),),
            ).fetchone()
        mock = today["progress"]
        return {
            "completed": mock["completedBefore"] + count,
            "previousDays": mock["previousDays"],
        }

    @app.post("/api/reviews", status_code=204)
    def add_review(review: Review) -> None:
        with db.connect() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO reviews (id, card_id, rating, day) VALUES (?, ?, ?, ?)",
                (review.id, review.cardId, review.rating, date.today().isoformat()),
            )

    @app.delete("/api/reviews/{review_id}", status_code=204)
    def undo_review(review_id: str) -> None:
        with db.connect() as conn:
            conn.execute("DELETE FROM reviews WHERE id = ?", (review_id,))

    @app.get("/api/settings")
    def get_settings() -> Settings:
        return settings()

    @app.put("/api/settings")
    def put_settings(new: Settings) -> Settings:
        with db.connect() as conn:
            conn.execute(
                "INSERT INTO settings (id, json) VALUES (1, ?) "
                "ON CONFLICT (id) DO UPDATE SET json = excluded.json",
                (new.model_dump_json(),),
            )
        return new

    @app.get("/api/voice")
    def voice_status() -> dict:
        return voice.status()

    @app.post("/api/voice/download", status_code=202)
    def download_voice() -> dict:
        voice.download()
        return voice.status()

    @app.websocket("/api/voice/listen")
    async def listen(socket: WebSocket, conversation: bool = False) -> None:
        # The check above covers ordinary requests only. Browsers always send an origin here.
        if urlsplit(socket.headers.get("origin", "")).hostname not in LOCAL_HOSTS:
            return await socket.close(1008)
        if voice.status()["state"] != "ready":
            return await socket.close(1013)
        await socket.accept()
        listener = await run_in_threadpool(voice.listener, conversation)
        await socket.send_json({"ready": True})
        try:
            while True:
                pcm = await socket.receive_bytes()
                for heard in await run_in_threadpool(listener.feed, pcm):
                    # When it was said, so that a slow computer can't rate a card shown since.
                    ago = listener.milliseconds_since(heard["start"])
                    await socket.send_json(
                        {"command": heard["command"], "text": heard["text"], "ignored": heard.get("ignored"), "ago": ago}
                    )
        except WebSocketDisconnect:
            pass

    # After `npm run build`, the backend serves the whole app from one address.
    if web_dir.is_dir():
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")

    return app
