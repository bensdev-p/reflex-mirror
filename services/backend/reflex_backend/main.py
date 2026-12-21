import json
import os
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .anki import AnkiProvider, MockAnki
from .db import Database

REPO = Path(__file__).resolve().parents[3]


class Settings(BaseModel):
    goal: int = Field(100, ge=10, le=1000)
    ambientAfterSeconds: int = Field(120, ge=15, le=3600)
    sleepAfterMinutes: int = Field(10, ge=1, le=240)
    use24Hour: bool = False


class Review(BaseModel):
    # The client creates the id, so a retried request cannot count twice.
    id: str = Field(min_length=8, max_length=64)
    cardId: str = Field(max_length=64)
    rating: Literal["again", "hard", "good", "easy"]


def create_app(
    db_path: Path | None = None,
    content_dir: Path = REPO / "content",
    web_dir: Path = REPO / "apps" / "mirror" / "dist",
    anki: AnkiProvider | None = None,
) -> FastAPI:
    app = FastAPI(title="Reflex")
    db = Database(db_path or Path(os.environ.get("REFLEX_DB", REPO / "data" / "reflex.db")))
    anki = anki or MockAnki(content_dir)
    today = json.loads((content_dir / "mock" / "today.json").read_text(encoding="utf-8"))

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "anki": "mock"}

    @app.get("/api/weather")
    def weather() -> dict:
        return today["weather"]

    @app.get("/api/calendar")
    def calendar() -> dict:
        return today["calendar"]

    @app.get("/api/anki")
    def anki_queue() -> dict:
        return {"decks": anki.decks(), "cards": anki.due_cards()}

    @app.get("/api/progress")
    def progress() -> dict:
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
        with db.connect() as conn:
            row = conn.execute("SELECT json FROM settings WHERE id = 1").fetchone()
        return Settings.model_validate_json(row[0]) if row else Settings()

    @app.put("/api/settings")
    def put_settings(settings: Settings) -> Settings:
        with db.connect() as conn:
            conn.execute(
                "INSERT INTO settings (id, json) VALUES (1, ?) "
                "ON CONFLICT (id) DO UPDATE SET json = excluded.json",
                (settings.model_dump_json(),),
            )
        return settings

    # After `npm run build`, the backend serves the whole app from one address.
    if web_dir.is_dir():
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")

    return app
