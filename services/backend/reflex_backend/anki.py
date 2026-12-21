"""Anki access.

`AnkiProvider` is the seam for Phase 3. The prototype uses `MockAnki`; a later
provider will talk to Anki Desktop, which keeps ownership of all scheduling.
"""

import json
from pathlib import Path
from typing import Protocol


class AnkiProvider(Protocol):
    def decks(self) -> list[dict]: ...

    def due_cards(self) -> list[dict]: ...


class MockAnki:
    def __init__(self, content_dir: Path):
        data = json.loads((content_dir / "mock" / "cards.json").read_text(encoding="utf-8"))
        self._decks = data["decks"]
        self._cards = data["cards"]

    def decks(self) -> list[dict]:
        return self._decks

    def due_cards(self) -> list[dict]:
        return self._cards
