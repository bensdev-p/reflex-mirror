# Reflex

A study mirror: hands-free Anki reviews, a practice patient, daily medical games and a quiet dashboard on a 1080 x 1920 portrait display.

This is the first clickable prototype. Everything runs on your own computer, and **all data is made up**. It does not touch Anki, the microphone or the camera.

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

## Try it without a mouse

The keys stand in for the Bluetooth remote.

| Key | In a review | Everywhere else |
|---|---|---|
| Space or Enter | Show answer, then Good | Select |
| Left / Down / Right | Again / Hard / Easy | Move |
| Backspace | Undo | Go back |
| Hold Space | Pause | Settings, from a main screen |
| H or Esc | Home | Home |

With a mouse or touch, press and hold the logo to open settings.

The panel beside the mirror is only for development. It jumps between screens, hides the pretend room reflection, and can switch off the weather, Anki or the patient to check that the rest keeps working. On a portrait display the panel disappears and the background is pure black, which looks like plain mirror behind the glass.

## Other commands

| Command | What it does |
|---|---|
| `npm run dev:web` | Starts the interface alone, without Python |
| `npm test` | Tests the review session logic |
| `npm run test:backend` | Tests the backend |
| `npm run build` | Checks types and builds the interface. The backend then serves it at <http://127.0.0.1:8000> |

## Where things are

```text
apps/mirror/        The interface (React, Vite, TypeScript, Tailwind)
services/backend/   The local server (FastAPI, SQLite)
content/            Sample cards, the shoulder station and the daily game
scripts/dev.mjs     Starts everything
docs/               How it is built and how it looks
```

More in [Architecture](docs/ARCHITECTURE.md) and [Design system](docs/DESIGN_SYSTEM.md).

Cases are fictional. Station feedback is a study aid, not an assessment.
