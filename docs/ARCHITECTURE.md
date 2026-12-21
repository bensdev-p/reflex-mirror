# Architecture

The browser shows the interface. A small FastAPI server on the same computer holds settings and the review log in SQLite (`data/reflex.db`). Both listen on `127.0.0.1` only.

## Rules

- **Failures stay local.** Each service loads on its own (`loadServices` in `store.ts`), each screen sits in an error boundary, and the 3D patient is a separate download.
- **The interface runs without the backend.** It falls back to the same files in `content/` that the backend serves, and reconnects by itself.
- **Anki owns scheduling.** Reflex will only ask Anki Desktop for cards and hand back ratings. It will never write to the collection.
- **One input path.** Keys become actions in `remote.ts`. The Bluetooth remote, voice and gestures should send those same actions.

## What is pretend

| Part | Now | Later |
|---|---|---|
| Anki | `MockAnki`, 25 sample cards that are always due | A provider for Anki Desktop behind `AnkiProvider` |
| Weather, calendar | `content/mock/today.json` | Real sources |
| Today's count | Starts at 42, then adds real presses from this prototype | Anki's own count |
| Patient | Basic shapes with scripted answers | TalkingHead, behind the same `PatientScene` props |
| External games | Open in a browser tab | Open inside the mirror with a way back |

## Review session

`lib/session.ts` is plain functions with tests. An Again card returns three cards later and does not count toward the goal. Timed sessions let the current card finish. Every rating has an id made by the interface, so a repeated request is stored once.

This queue exists only to make the prototype feel right. Anki decides card order once it is connected.
