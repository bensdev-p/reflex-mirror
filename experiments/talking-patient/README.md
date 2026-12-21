# Talking patient test

Track C of the roadmap: one standardized patient who talks, answers typed questions, follows typed exam instructions, and shows pain where his case says it should hurt. It is a standalone experiment and shares nothing with the interface prototype.

## Run it on Windows

1. Install [Node.js](https://nodejs.org) (22 LTS or newer).
2. In PowerShell:

   ```powershell
   cd experiments\talking-patient
   npm install
   npm run dev
   ```

3. Open http://127.0.0.1:5180 in Chrome or Edge, click **Enter room**, then **Run the whole test**.

After `npm install` it runs offline. Add `?kiosk` to the address to hide the test panel, or `#low` to use the Raspberry Pi settings.

## The case

Everything about this patient is in [`cases/painful-arc.json`](cases/painful-arc.json): his story, how far each joint moves, where it hurts, and the published source for each number. The code holds none of it, so another patient is another file.

| Movement | How far | Right shoulder | Source |
|---|---|---|---|
| Forward and up | 160° | Hurts from 60° to 120°, eases above | [average of 2,404 adults](https://link.springer.com/article/10.1186/s12891-020-03665-9), [painful arc](https://gpnotebook.com/pages/musculoskeletal-medicine/painful-arc) |
| Out to the side and up | 150° | Hurts from 60° to 120°, eases above | Same two |
| Turn outward | 60° | Painless | Same average (57° to 61°) |
| Turn inward | 70° | Painless | [Physiopedia](https://www.physio-pedia.com/Range_of_Motion_Normative_Values) |
| Backward | 50° | Painless | Same. Sources quote 50° or 60° |
| Across the body | 30° | Painless | Same. Sources quote 30° to 50° |
| Bend the elbow | 140° | Painless | [Normal joint motion table](https://pmc.ncbi.nlm.nih.gov/articles/PMC9218764/table/T1) |
| Straighten the elbow | Fully straight | Painless | None needed |

The first version stopped the right arm at 95°. That was a guess, and it did not fit his story: with this kind of shoulder pain, moving hurts but [the full range can usually be coached](https://www.jabfm.org/content/37/6/1156). An arm that will not go further in any direction points to a different problem, such as a frozen shoulder, which could be the second patient.

**This has not been reviewed by a clinician.** The sources were read as search extracts, not full articles, so check them against a teaching reference before using the case for assessment.

## Talking to him

Type in your own words, for example "Can you raise both of your arms out to your sides?", "Stop when it hurts", "Now the left" or "Does it wake you at night?". `src/understand.js` turns that into the structured request from roadmap 8.4, using plain rules. It runs offline and always gives the same answer. The rules cover common phrasings, not every one, and only the first movement in a sentence is done. Hands-on, resisted and named tests are recognized but not built. `npm test` lists the phrases it is known to understand.

## What we learned

**Joint control works alongside TalkingHead's idle and speech animation.** TalkingHead rewrites the skeleton every frame and then calls an `update` hook before drawing. `src/shoulder.js` blends the arm bones towards the exam position inside that hook, so nothing accumulates and the library keeps the head, breathing, blinking and lips. `npm run check` (after `npm run build`) tests this over ten raises with speech and the library's hand gestures running at the same time, then tries every movement (set `CHROME` to your Chrome path if it is not found).

Things to know before building on this:

- **Breathing skews joint angles.** TalkingHead stretches the chest unevenly to breathe, which made three.js report rotations up to 2° off and let the arm pass its limit. The code multiplies bone rotations directly instead.
- **The library's random standing poses are replaced.** They include hip-out and turned stances that do not suit a patient. He has one seated and one standing pose with a slow weight shift.
- **The library plans pose changes up to 20 seconds ahead.** One planned while he sat could sit him down again in the middle of a standing exam. `setPose` now updates whatever is queued.
- **The library loads lip-sync by computed path**, which Vite cannot follow, so it is imported directly.

## Raspberry Pi 4

Nothing here has been run on a Pi. `#low` turns off shadows and edge smoothing, draws at 75% resolution and caps at 30 fps.

| Part | Evidence | Expectation on a Pi 4 |
|---|---|---|
| Moving the skeleton and face | Measured on the first version: 0.07 ms per frame on a 2.3 GHz Xeon, 0.5 ms with Chrome slowed 6 times | Comfortable |
| Drawing | 6,250 triangles in 6 draw calls with `#low`. Not measured on Pi graphics | **Guess:** 20 to 30 fps with `#low` |
| This voice (Kokoro), live | sherpa-onnx [measured](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 2.8 seconds of work per second of speech on a Pi 4 | Too slow. Use Piper, or generate speech on another computer |

To replace the guess, open the page on the Pi with `#low` and press **10 s benchmark**.

## Guesses to confirm

- How strong the pain is inside the 60° to 120° band. It peaks near 90°, with a trace left above 120°.
- Both arms get the same range, although real people differ between sides and with age.
- He leans away, hikes the shoulder and slows down when it hurts.
- His history (three weeks, painting a ceiling, stocking shelves, night pain) is invented to fit the pattern.
- The countdown starts at 12:00 to match the mockup.

There is no microphone, speech recognition or language model yet. His answers are recorded lines.

## Files

| Path | Purpose |
|---|---|
| `cases/painful-arc.json` | This patient: story, findings, sources |
| `src/understand.js` | Turns typed words into a request |
| `src/shoulder.js` | Arm movements, pain and guarding |
| `src/patient.js` | TalkingHead setup, expressions, grimace and speech |
| `src/poses.js` | Seated and standing poses |
| `src/room.js` | Exam room |
| `tools/build-patient.mjs` | Generates `public/patient.glb` |
| `tools/make-voice.py` | Records the lines in the case file and times each word |
| `tools/check.mjs` | Checks movement, pain and speech in a browser |
| `tools/understand.test.mjs` | Checks the typed phrases |

## Credits

- [TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen, MIT. Also the source of the rig, skin weights and face shapes.
- [MakeHuman / MPFB](https://github.com/makehumancommunity/mpfb2) body mesh and body shapes, CC0.
- [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice `am_michael`, Apache 2.0.
- [three.js](https://threejs.org), MIT. [Manrope](https://github.com/sharanda/manrope), SIL Open Font License.
