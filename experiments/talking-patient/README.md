# Talking patient test

Track C of the roadmap: standardized patients who talk, answer typed questions, follow typed exam instructions, and show pain where their case says it should hurt. There are two so far, and both walk in with "shoulder pain". It is a standalone experiment and shares nothing with the interface prototype.

## Run it on Windows

1. Install [Node.js](https://nodejs.org) (22 LTS or newer).
2. In PowerShell:

   ```powershell
   cd experiments\talking-patient
   npm install
   npm run dev
   ```

3. Open http://127.0.0.1:5180 in Chrome or Edge, click **Enter room**, then **Run the whole test**.

After `npm install` it runs offline. Add `?case=frozen-shoulder` to the address to start with the second patient, `?kiosk` to hide the test panel, or `#low` to use the Raspberry Pi settings.

## The cases

Spoiler: this section gives the answers.

Everything about a patient is in one file in [`cases/`](cases): story, how far each joint moves, where it hurts, clothes and hair, and the published source for each number. The code holds none of it. To add a patient, add a file there and record the lines with `tools/make-voice.py`.

| Normal arm | How far | Source |
|---|---|---|
| Forward and up | 160° | [average of 2,404 adults](https://link.springer.com/article/10.1186/s12891-020-03665-9) |
| Out to the side and up | 150° | Same |
| Turn outward | 60° | Same (57° to 61°) |
| Turn inward | 70° | [Physiopedia](https://www.physio-pedia.com/Range_of_Motion_Normative_Values) |
| Backward | 50° | Same. Sources quote 50° or 60° |
| Across the body | 30° | Same. Sources quote 30° to 50° |
| Bend the elbow | 140° | [Normal joint motion table](https://pmc.ncbi.nlm.nih.gov/articles/PMC9218764/table/T1) |

**Daniel, right shoulder: painful arc.** The full range is there. Lifting hurts [from 60° to 120°](https://gpnotebook.com/pages/musculoskeletal-medicine/painful-arc) and eases above, and [the full range can usually be coached](https://www.jabfm.org/content/37/6/1156). Everything else is painless.

**Martin, left shoulder: frozen shoulder.** Every shoulder movement stops short and hurts at its end. His elbow is normal.

| Martin's left arm | Stops at | Source |
|---|---|---|
| Forward and up | 105° | [Middle value in one treatment study](https://pmc.ncbi.nlm.nih.gov/articles/PMC13453046/) |
| Out to the side and up | 80° | Same (79°) |
| Turn inward | 30° | Same (32°) |
| Turn outward | 25° | [Average in a randomized trial](https://www.researchgate.net/publication/8484939_Effectiveness_of_physical_therapy_for_patients_with_adhesive_capsulitis_A_randomized_controlled_trial) (26°). The study above had 38° |
| Backward | 30° | **Guess.** Sources say [all directions are lost](https://www.aafp.org/pubs/afp/issues/2008/0215/p453.html) but gave no number |
| Across the body | 15° | **Guess**, same reason |

**Neither case has been reviewed by a clinician.** The sources were read as search extracts, not full articles, so check them against a teaching reference before using a case for assessment.

## Talking to him

Type in your own words, for example "Can you raise both of your arms out to your sides?", "Stop when it hurts", "Now the left" or "Does it wake you at night?". `src/understand.js` turns that into the structured request from roadmap 8.4, using plain rules. It runs offline and always gives the same answer. The rules cover common phrasings, not every one, and only the first movement in a sentence is done. Hands-on, resisted and named tests are recognized but not built. `npm test` lists the phrases it is known to understand.

## What we learned

**Joint control works alongside TalkingHead's idle and speech animation.** TalkingHead rewrites the skeleton every frame and then calls an `update` hook before drawing. `src/shoulder.js` blends the arm bones towards the exam position inside that hook, so nothing accumulates and the library keeps the head, breathing, blinking and lips. `npm run check` (after `npm run build`) tests this over ten raises with speech and the library's hand gestures running at the same time, then tries every movement, for every case (set `CHROME` to your Chrome path if it is not found).

Things to know before building on this:

- **Breathing skews joint angles.** TalkingHead stretches the chest unevenly to breathe, which made three.js report rotations up to 2° off and let the arm pass its limit. The code multiplies bone rotations directly instead.
- **The library's random standing poses are replaced.** They include hip-out and turned stances that do not suit a patient. Patients have one seated and one standing pose with a slow weight shift.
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

- How strong the pain is. Daniel's peaks near 90° with a trace left above 120°. Martin's starts in the last third or so of each movement.
- A healthy arm is the same in both patients, although real people differ between sides and with age.
- They lean away, hike the shoulder and slow down when it hurts.
- Both histories are invented to fit the pattern.
- Both patients share one body, with different hair, clothes and voice. Most people with a frozen shoulder are women aged 40 to 60, so a woman's body model is worth adding.
- The countdown starts at 12:00 to match the mockup.

There is no microphone, speech recognition or language model yet. His answers are recorded lines.

## Files

| Path | Purpose |
|---|---|
| `cases/*.json` | The patients: story, findings, looks, sources |
| `src/palette.js` | Clothes and hair colours |
| `src/understand.js` | Turns typed words into a request |
| `src/shoulder.js` | Arm movements, pain and guarding |
| `src/patient.js` | TalkingHead setup, expressions, grimace and speech |
| `src/poses.js` | Seated and standing poses |
| `src/room.js` | Exam room |
| `tools/build-patient.mjs` | Generates `public/patient.glb` |
| `tools/make-voice.py` | Records new or changed lines from the case files and times each word |
| `tools/check.mjs` | Checks movement, pain and speech in a browser |
| `tools/understand.test.mjs` | Checks the typed phrases |

## Credits

- [TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen, MIT. Also the source of the rig, skin weights and face shapes.
- [MakeHuman / MPFB](https://github.com/makehumancommunity/mpfb2) body mesh and body shapes, CC0.
- [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voices `am_michael` and `am_adam`, Apache 2.0.
- [three.js](https://threejs.org), MIT. [Manrope](https://github.com/sharanda/manrope), SIL Open Font License.
