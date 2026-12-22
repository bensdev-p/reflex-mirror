# Reflex

A study mirror: hands-free Anki reviews, a practice patient, daily medical games and a quiet dashboard on a 1080 x 1920 portrait display.

Everything runs on your own computer. It starts with made-up cards, and can review real ones through Anki. The weather and calendar are still made up, the two practice patients are fictional, and nothing uses the camera. The microphone stays off unless you switch on voice commands.

## Run it on Windows

You need these once:

1. [Git](https://git-scm.com/download/win)
2. [Node.js](https://nodejs.org/) 22.12 or newer (the LTS version)
3. [Python](https://www.python.org/downloads/) 3.11 or newer. Tick **Add python.exe to PATH** in the installer.

Then open **Command Prompt** (not PowerShell, which may block `npm`) and run:

```bat
git clone https://github.com/bensdev-p/reflex-mirror.git
cd reflex-mirror
npm ci
npm run dev
```

Open <http://127.0.0.1:5173> in Chrome or Edge. The first start takes about a minute longer while it sets up Python. Press `Ctrl+C` to stop.

Next time, you only need `cd reflex-mirror` and `npm run dev`. To get new changes, stop Reflex, then run `git pull` and `npm ci` first.

### If something goes wrong

| What you see | What to do |
|---|---|
| `running scripts is disabled on this system` | You are in PowerShell. Use Command Prompt. |
| `'npm' is not recognized` | Install Node.js, then open a new Command Prompt. |
| `Python 3.11 or newer was not found` | Install Python with the PATH box ticked, then open a new Command Prompt. The interface still runs without it. |
| `Your local changes to ... package-lock.json would be overwritten` | Run `git checkout -- package-lock.json` and try again. Use `npm ci`, not `npm install`, because `npm install` can change that file. |
| `Port 5173 is already in use` | Reflex is already running in another window. Close that one. |

## Use real Anki cards

Reflex works through Anki on the same computer. Anki picks the cards and does all the scheduling.

**Reflex only works in an Anki profile named `Reflex Test`.** In any other profile it reads nothing and rates nothing, so your normal collection stays untouched while we test.

1. Install [Anki](https://apps.ankiweb.net/).
2. In Anki, choose **Tools, Add-ons, Get Add-ons**, enter `2055492159` (AnkiConnect), and restart Anki.
3. Choose **File, Switch Profile, Add**, name it exactly `Reflex Test`, and open it.
4. **Don't sign in to AnkiWeb in this profile.** Practice ratings should never sync to a real account.
5. Bring in some cards with **File, Import** and an `.apkg` deck. To copy a deck of your own, open your normal profile first and use **File, Export** with media included. That only makes a file.
6. Start Reflex, open Settings (hold the logo) and switch on **Use my Anki cards**.

A `.colpkg` file replaces everything in the open profile. Import one only while `Reflex Test` is open.

Keep Anki running while you review. It can stay behind other windows.

| What the mirror says | What to do |
|---|---|
| Can't reach Anki | Start Anki. The mirror notices within a few seconds. If Anki is already open, visit `http://127.0.0.1:8765` in your browser. If that page doesn't load, AnkiConnect isn't running: install it (step 2) and restart Anki. |
| Back up Anki first | Choose File, Create Backup. Reflex doesn't start a review until Anki has made at least one backup of the profile. |
| Choose which cards to keep | Only with AnkiWeb. See below. |
| Anki has another profile open | Choose File, Switch Profile and open `Reflex Test`. |
| AnkiConnect needs an update | Choose Tools, Add-ons, Check for Updates, then restart Anki. |
| Anki didn't let Reflex in | AnkiConnect has an API key. Run `set REFLEX_ANKI_KEY=your-key` before `npm run dev`. |

Known limits: cards that ask you to type show only the answer and custom fonts stored in a deck are not loaded.

### Backups and AnkiWeb

Anki makes the backups: about half an hour after a change, and when it closes. Reflex checks that one exists before each review and tells you if the newest is older than your last day of reviews. To go back to one, choose **File, Revert to Backup** in Anki.

Reflex syncs only if the open Anki profile is signed in to AnkiWeb. `Reflex Test` shouldn't be, so there it does nothing. In a signed-in profile it syncs before a review, after it, and when you leave one unfinished. If AnkiWeb can't be reached, you can still review and the ratings sync later. Reviews that have synced can't be undone from the mirror.

Sometimes the cards here and on AnkiWeb can't be combined, and one copy has to replace the other. Reflex never picks. It waits until you choose in Anki's window: **Upload** replaces the cards on AnkiWeb with the ones here, **Download** does the opposite, and **Cancel** changes nothing.

## See a practice patient

Open **Practice** and pick Daniel or Martin. You have 12 minutes to take a history and examine the shoulder. Then you say what you think it is, and see what you covered and missed.

There are three ways to talk to the patient:

- **Pick a question** from the lists under the picture, with the remote, keys or mouse.
- **Say it** in your own words, if voice commands are on. Wait until the bottom of the screen shows **Listening**.
- **Type it** in the panel beside the mirror, on a laptop.

You can combine things, such as "Hi, I'm a medical student. What brings you in today?" For the exam, try "Raise both arms out to the side", "Now just the left", "Lift your right arm until it hurts" or "Turn your arms outward". "End the station" finishes early.

The patient answers from a fixed set of recorded lines and matches your words with simple rules, so some questions get "Could you say that another way?" There are no hands-on, resisted or named tests yet.

The findings come from published sources, listed in each file in `content/cases`. They were read as search extracts, a few numbers are marked there as guesses, and no clinician has reviewed them.

## Use your voice

1. Open Settings (hold the logo) and switch on **Voice commands**.
2. Allow the microphone when the browser asks. The first time, Reflex also downloads its speech recognizer (58 MB).
3. Go to Today or Review and wait for **Listening** in the top right corner.

| Say | What happens |
|---|---|
| "Start reviewing" | Starts or continues a review, from Today or Review |
| "Show answer" | Turns the card over |
| "Again", "Hard", "Good", "Easy" | Rates the card, once the answer is showing |
| "Scroll down" | Moves down a long Anki card |
| "Undo" | Takes back the last rating |
| "Pause", "Resume" | Stops and continues the clock |
| "End session" | Finishes early. The other cards stay due |
| "Go home" | Back to Today. The review waits for you |

With a practice patient, whatever you say goes to the patient. Review commands do nothing there, and only "Go home" still works.

Say the command by itself, with a short pause before and after. "Good" rates a card, "that sounds good" does not. The corner repeats each command it carried out. On a laptop, the panel beside the mirror also shows which microphone is open, how loud it is, and the last thing it heard.

The microphone is open only on Today, Review, during a review, on the summary after it, and in the exam room with a practice patient. It is muted while the patient talks, so he can't answer himself. Speech is recognized on this computer and never recorded or sent anywhere. Reflex only turns sounds shorter than 2.5 seconds into text (12 seconds in the exam room), and forgets that text straight away.

| What the mirror says | What to do |
|---|---|
| Microphone blocked | Click the icon beside the web address and allow the microphone. |
| No microphone | Check that one is plugged in and chosen in Windows sound settings. |
| No sound | Reflex has a microphone open but it is silent. In the panel beside the mirror, choose another one and check that the bar moves when you talk. If it doesn't, look at System, Sound, Input in Windows settings. |
| Listening, but nothing happens | See what the panel says it heard. Steady loud noise can hide the pauses between words. |
| Voice stopped | The backend isn't answering. Look at the Command Prompt window. |

## Try it without a mouse

The keys stand in for the Bluetooth remote.

| Key | In a review | Everywhere else |
|---|---|---|
| Space or Enter | Show answer, then Good | Select |
| Left / Down / Right | Again / Hard / Easy | Move |
| Up | Scroll a long card | Move |
| Backspace | Undo | Go back |
| Hold Space | Pause | Settings, from a main screen |
| H or Esc | Home | Home |

With a mouse or touch, press and hold the logo to open settings.

The panel beside the mirror is only for development. It jumps between screens, hides the pretend room reflection, and can switch off the weather, Anki or the patient to check that the rest keeps working. On a portrait display the panel disappears and the background is pure black, which looks like plain mirror behind the glass.

## Other commands

| Command | What it does |
|---|---|
| `npm run dev:web` | Starts the interface alone, without Python |
| `npm test` | Tests the review session, the patient's understanding and the cases |
| `npm run test:patient` | Checks the 3D patient's movements against each case. Needs Chrome |
| `npm run test:backend` | Tests the backend |
| `npm run build` | Checks types and builds the interface. The backend then serves it at <http://127.0.0.1:8000> |

## Where things are

```text
apps/mirror/        The interface (React, Vite, TypeScript, Tailwind)
services/backend/   The local server (FastAPI, SQLite)
content/            Sample cards, the patients and the daily game
scripts/dev.mjs     Starts everything
docs/               How it is built and how it looks
```

More in [Architecture](docs/ARCHITECTURE.md) and [Design system](docs/DESIGN_SYSTEM.md).

Cases are fictional. Station feedback is a study aid, not an assessment.

The patient is built from [TalkingHead](https://github.com/met4citizen/TalkingHead) (MIT) and [MakeHuman](https://github.com/makehumancommunity/mpfb2) base shapes (CC0). His voices were recorded with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).
