# Working on Reflex

- This repository is public. Never commit personal details, real Anki collections, calendar data, keys or patient information.
- Everything must run offline at no cost, on Windows for development and a Raspberry Pi 4 later. Avoid live blur and heavy animation.
- Design at 1080 x 1920. Look at each changed screen at that size and in a laptop window.
- Every screen must work from the keyboard actions in `apps/mirror/src/lib/remote.ts`.
- Never write to an Anki collection directly, and keep the profile lock in `anki_review.py`. Test only with throwaway or copied collections.
- Show card HTML only through `CardFrame`.
- Before committing, run `npm test`, `npm run build` and `npm run test:backend`.
- Install with `npm ci`. Use `npm install` only to change a dependency, and commit the lock file with it.

See `docs/ARCHITECTURE.md` and `docs/DESIGN_SYSTEM.md`.
