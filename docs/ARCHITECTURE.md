# Architecture

The browser shows the interface. A small FastAPI server on the same computer holds settings and the review log in SQLite (`data/reflex.db`). Both listen on `127.0.0.1` only.

## Rules

- **Failures stay local.** Each service loads on its own (`loadServices` in `store.ts`), each screen sits in an error boundary, and the 3D patient is a separate download.
- **The interface runs without the backend.** It falls back to the same files in `content/` that the backend serves, and reconnects by itself.
- **Anki owns scheduling.** Reflex shows what Anki's reviewer shows and hands back ratings. It never opens the collection file.
- **One named profile.** Every request checks the open Anki profile first. See below.
- **One input path.** Keys become actions in `remote.ts`. The Bluetooth remote, voice and gestures should send those same actions.

## What is pretend

| Part | Now | Later |
|---|---|---|
| Cards | 25 sample cards, until "Use my Anki cards" is on | Always Anki |
| Weather, calendar | `content/mock/today.json` | Real sources |
| Today's count | With sample cards, starts at 42 and adds this prototype's ratings | Anki's own count |
| Patient | Basic shapes with scripted answers | TalkingHead, behind the same `PatientScene` props |
| External games | Open in a browser tab | Open inside the mirror with a way back |

## Anki

`anki_connect.py` speaks to the AnkiConnect add-on. `anki_review.py` runs the session.

- **Profile lock.** `_open` reads the open profile and refuses anything but `REFLEX_ANKI_PROFILE` (`Reflex Test`). It then sends Anki's id for that open collection with every call, so a profile switch halfway through fails instead of reaching the wrong collection.
- **A rating counts once.** The interface gives each rating an id and may send it again. If a reply is lost, `_settle` looks in Anki's history to see whether the rating arrived.
- **Undo only undoes our own rating.** It first checks that the newest review of that card is the one Reflex made.
- **Reload after undo.** Anki's reviewer keeps showing the old card while its window is in the background. Rating it would hit the wrong card, so `_reload` leaves the reviewer and opens it again.
- **Cards are untrusted.** Templates run their own scripts, so `CardFrame` shows them in a sandboxed frame that cannot read Reflex or call its API. `card/runtime.js` supplies what templates expect from Anki, including image occlusion.
- **Local pages only.** The backend rejects commands from other websites open in the same browser.

- **No backup, no review.** Anki makes the backups. AnkiConnect can't ask for one, so Reflex only looks at the files in the profile's `backups` folder. It refuses to start without one and warns when the newest is older than the last day of reviews.
- **Sync around each session.** `_sync` runs before a session, at its end, and when the mirror goes quiet with one unfinished. A failed sync never blocks a review, and one that takes over 20 seconds is stopped. It leaves images and sounds to Anki's own background sync. A profile that isn't signed in skips all this.
- **A person decides a full sync.** When Anki asks which copy replaces the other, Reflex shows the question and waits. No code path answers it.
- **Synced ratings are final.** A sync clears Anki's undo history, so `ReviewSession.synced` marks how far back undo may go.

Before pointing Reflex at a real collection, try a full AnKing deck and a sync with a throwaway AnkiWeb account.

## Sample review session

`lib/session.ts` is plain functions with tests. An Again card returns three cards later and does not count toward the goal. Timed sessions let the current card finish. Every rating has an id made by the interface, so a repeated request is stored once.

This queue is only for the sample cards. With Anki, every rating counts as a review, including Again, because that is how Anki counts.
