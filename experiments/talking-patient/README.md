# Talking patient test

Track C of the roadmap: one standardized patient who talks, changes expression, raises his arms with a limited right shoulder and grimaces. It is a standalone experiment and shares nothing with the interface prototype.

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

## What we learned

**Joint control works alongside TalkingHead's idle and speech animation.** TalkingHead rewrites the skeleton every frame and then calls an `update` hook before drawing. `src/shoulder.js` blends the arm bones towards the exam position inside that hook, so nothing accumulates and the library keeps the head, breathing, blinking and lips. `npm run check` tests this over ten raises with speech and the library's hand gestures running at the same time (set `CHROME` to your Chrome path if it is not found).

Things to know before building on this:

- **Breathing skews joint angles.** TalkingHead stretches the chest unevenly to breathe, which made three.js report rotations up to 2° off and let the arm pass its limit. The code multiplies bone rotations directly instead.
- **The library's random standing poses are replaced.** They include hip-out and turned stances that do not suit a patient. He has one seated and one standing pose with a slow weight shift.
- **The library loads lip-sync by computed path**, which Vite cannot follow, so it is imported directly.

## Raspberry Pi 4

Nothing here has been run on a Pi. `#low` turns off shadows and edge smoothing, draws at 75% resolution and caps at 30 fps.

| Part | Evidence | Expectation on a Pi 4 |
|---|---|---|
| Moving the skeleton and face | Measured 0.07 ms per frame on a 2.3 GHz Xeon, 0.5 ms with Chrome slowed 6 times | Comfortable |
| Drawing | 6,250 triangles in 6 draw calls with `#low`. Not measured on Pi graphics | **Guess:** 20 to 30 fps with `#low` |
| This voice (Kokoro), live | sherpa-onnx [measured](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 2.8 seconds of work per second of speech on a Pi 4 | Too slow. Use Piper, or generate speech on another computer |

To replace the guess, open the page on the Pi with `#low` and press **10 s benchmark**.

## Guesses to confirm

- Right shoulder stops at 95° and starts to hurt at 65°. The left reaches 170°. These were picked to look like the mockup and have not been checked against a clinical reference.
- He leans away, hikes the shoulder and bends the elbow when it hurts.
- The recorded lines (three weeks, painting a ceiling, night pain) are invented for the test.
- The countdown starts at 12:00 to match the mockup.

There is no microphone, speech recognition or language model yet. The question buttons play recorded answers.

## Files

| Path | Purpose |
|---|---|
| `src/shoulder.js` | Arm movement, limits, pain and guarding |
| `src/patient.js` | TalkingHead setup, expressions, grimace and speech |
| `src/poses.js` | Seated and standing poses |
| `src/room.js` | Exam room |
| `tools/build-patient.mjs` | Generates `public/patient.glb` |
| `tools/make-voice.py` | Records the lines in `tools/voice-lines.json` and times each word |
| `tools/check.mjs` | Automated checks |

## Credits

- [TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen, MIT. Also the source of the rig, skin weights and face shapes.
- [MakeHuman / MPFB](https://github.com/makehumancommunity/mpfb2) body mesh and body shapes, CC0.
- [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice `am_michael`, Apache 2.0.
- [three.js](https://threejs.org), MIT. [Manrope](https://github.com/sharanda/manrope), SIL Open Font License.
