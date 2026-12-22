# Architecture

The browser shows the interface. A small FastAPI server on the same computer holds settings and the review log in SQLite (`data/reflex.db`). Both listen on `127.0.0.1` only.

## Rules

- **Failures stay local.** Each service loads on its own (`loadServices` in `store.ts`), each screen sits in an error boundary, and the 3D patient is a separate download.
- **The interface runs without the backend.** It falls back to the same files in `content/` that the backend serves, and reconnects by itself.
- **Anki owns scheduling.** Reflex shows what Anki's reviewer shows and hands back ratings. It never opens the collection file.
- **One named profile.** Every request checks the open Anki profile first. See below.
- **One input path.** Keys and spoken commands become actions in `remote.ts`. Gestures should do the same. Spoken commands have their own actions, because a button's meaning changes with the screen: "show answer" must never turn into Good.

## What is pretend

| Part | Now | Later |
|---|---|---|
| Cards | 25 sample cards, until "Use my Anki cards" is on | Always Anki |
| Weather, calendar | `content/mock/today.json` | Real sources |
| Today's count | With sample cards, starts at 42 and adds this prototype's ratings | Anki's own count |
| Patient | Two fictional cases with recorded answers | More cases, hands-on tests |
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

## Practice patient

- **The case decides, the model only acts.** Each patient is one file in `content/cases` with their lines, range of movement, where it hurts, and sources. `shoulder.ts` never moves an arm past the range in that file. `content/stations/shoulder.json` holds the checklist and the diagnoses to choose from.
- **One place for the conversation.** `lib/visit.ts` handles buttons, speech and typing the same way. `understand.ts` turns a sentence into one of a fixed set of requests with plain rules, offline.
- **It works without 3D.** If the scene fails, the questions still give answers as text. `outcome` in `stations.ts` says what a movement would have shown.
- **3D.** `examRoom.ts` draws the room at 30 frames a second, and drops shadows and sharpness if the computer can't keep up. TalkingHead moves the face, breath and lips. Reflex takes over the arms after it, each frame.
- **Three.js version.** TalkingHead decides it. Keep one copy.

`npm run test:patient` steps through every movement in Chrome and compares the measured angles with the case. `apps/mirror/scripts` rebuilds the 3D model and records the lines.

## Voice

The page captures the microphone and streams it to `/api/voice/listen` on this computer. `voice.py` finds the speech, turns it into text, and `voice_commands.py` decides if it is a command.

- **Optional.** `requirements-voice.txt` is installed separately. If that fails, only voice is missing.
- **Whole utterances only.** The recognizer hears any English, so ordinary talk becomes ordinary text and matches nothing. A recognizer limited to our words would force talk into the nearest command.
- **A rating needs quiet.** 0.6 seconds without speech before and after it. This is the main reason a rating takes a moment.
- **A rating belongs to the card it was said to.** The backend reports how long ago a word began, and the review ignores words from before the answer appeared.
- **A missed word beats a wrong one.** Single words must match exactly. "Show answer" is matched loosely, because turning a card over does no harm.
- **Talking to a patient is separate.** In the exam room the page asks for `?conversation=true`. Longer sentences and pauses are allowed, and the backend never returns a rating. While the patient talks, and a moment after, the page sends silence instead of the microphone. Without that he hears himself and answers.
- **Private.** The microphone is open only on the screens in `voiceRules.ts`, and the corner says so. Audio and text are never stored or logged.

The recognizer is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) with the Kroko English model and Silero voice detection. The model is downloaded from the sherpa-onnx releases, checked against a fixed checksum and kept in `data/voice`. Its makers describe it as free for non-commercial use, so check the license before using Reflex for anything else.

## Sample review session

`lib/session.ts` is plain functions with tests. An Again card returns three cards later and does not count toward the goal. Timed sessions let the current card finish. Every rating has an id made by the interface, so a repeated request is stored once.

This queue is only for the sample cards. With Anki, every rating counts as a review, including Again, because that is how Anki counts.
