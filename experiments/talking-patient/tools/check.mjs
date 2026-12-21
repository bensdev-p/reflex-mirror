/**
 * Proves that joint control coexists with TalkingHead's idle and speech animation.
 * Runs the built page in Chrome with a stepped clock, so results do not depend on this computer's speed.
 *
 *   npm run build && npm run check        (set CHROME=/path/to/chrome if it is not found)
 */
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 5189, strictPort: true, host: '127.0.0.1' } });
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:5189/');
  await page.waitForFunction(() => window.reflex && !document.getElementById('enter').disabled, null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const R = window.reflex, P = R.patient, X = P.exam, H = P.head;
    R.stop();
    R.enter();
    R.renderer.render = () => {}; // only the skeleton and face matter here
    const DT = 1000 / 30;
    const morph = (n) => H.mtAvatar[n].applied;
    const visemes = () => Math.max(...H.visemeNames.map((v) => morph(`viseme_${v}`)));
    const run = (ms, each) => { for (let t = 0; t < ms; t += DT) { R.step(DT); each?.(t); } };
    const out = {};

    // 1. Idle motion is alive, and the arms are the library's own when the exam is off
    let headMin = 9, headMax = -9, breath = 0, blink = 0;
    R.standUp(); run(2500);
    run(15000, () => {
      const y = H.objectHead.quaternion.y; headMin = Math.min(headMin, y); headMax = Math.max(headMax, y);
      breath = Math.max(breath, morph('chestInhale')); blink = Math.max(blink, morph('eyeBlinkLeft'));
    });
    out.idle = { head: headMax - headMin, breath, blink, weight: Math.max(X.arms.Left.weight, X.arms.Right.weight) };

    // 2. Ten full raises while he is speaking: angle error, limit and face
    let err = 0, over = 0, mouth = 0, pain = 0, squint = 0, frames = 0, blinks = 0, reach = 0, heldSway = [9, -9], jump = 0, last = null;
    const text = P.lines.onset;
    for (let i = 0; i < 10; i++) {
      X.command({ movement: i % 2 ? 'abduction' : 'flexion', side: 'both' });
      let spoke = 0;
      for (let t = 0; X.busy && t < 20000; t += DT) {
        if (t >= spoke) { // same call the page uses, but silent and on the stepped clock
          text.words.forEach((w, j) => {
            const v = H.lipsyncWordsToVisemes(H.lipsyncPreProcessText(w, 'en'), 'en');
            v.visemes.forEach((n, m) => { const at = H.animClock + text.wtimes[j] + m * 70; H.animQueue.push({ template: { name: 'viseme' }, ts: [at - 40, at + 20, at + 110], vs: { [`viseme_${n}`]: [null, 0.6, 0] } }); });
          });
          H.speakWithHands(0, 1); // force the library's hand gestures on top as well
          spoke = t + 5000;
        }
        R.step(DT);
        frames++;
        for (const s of ['Left', 'Right']) {
          const a = X.arms[s], real = X.measure(s);
          if (a.weight > 0.995) err = Math.max(err, Math.abs(real - a.angle));
          if (a.weight > 0.995) over = Math.max(over, real - X.findings[s].max);
        }
        const now = X.measure('Right');
        if (last !== null) jump = Math.max(jump, Math.abs(now - last));
        last = now;
        mouth = Math.max(mouth, X.phase === 'hold' ? visemes() : 0);
        pain = Math.max(pain, X.pain);
        if (X.phase === 'hold') { squint = Math.max(squint, morph('eyeSquintRight')); reach = Math.max(reach, X.measure('Left')); const y = H.objectHead.quaternion.y; heldSway = [Math.min(heldSway[0], y), Math.max(heldSway[1], y)]; }
      }
    }
    out.raise = { err, over, mouth, pain, squint, frames, reach, sway: heldSway[1] - heldSway[0], jump };

    // 3. Afterwards he returns to the same rest, with the grimace gone
    run(6000);
    out.after = { weight: X.arms.Right.weight, right: X.measure('Right'), left: X.measure('Left'), fixed: H.getFixedValue('browDownLeft'), phase: X.phase };
    return out;
  });
  const n = (x, d = 1) => Number(x).toFixed(d);
  check('Idle motion runs (head, breathing, blinking)', r.idle.head > 0.02 && r.idle.breath > 0.3 && r.idle.blink > 0.8, `head ${n(r.idle.head, 3)}, breath ${n(r.idle.breath, 2)}, blink ${n(r.idle.blink, 2)}`);
  check('Exam leaves the arms alone at rest', r.idle.weight === 0, `weight ${r.idle.weight}`);
  check('Arm follows the commanded angle over 10 raises', r.raise.err < 3, `worst error ${n(r.raise.err)} degrees in ${r.raise.frames} frames`);
  check('Range limit is never passed', r.raise.over < 1.5, `worst overshoot ${n(r.raise.over)} degrees`);
  check('Healthy arm reaches overhead', r.raise.reach > 160, `${n(r.raise.reach)} degrees`);
  check('No sudden jumps in the sore arm', r.raise.jump < 8, `largest step ${n(r.raise.jump)} degrees per frame at 30 fps`);
  check('Mouth keeps moving while the arm is held', r.raise.mouth > 0.35, `viseme ${n(r.raise.mouth, 2)}`);
  check('Head keeps moving while the arm is held', r.raise.sway > 0.01, `sway ${n(r.raise.sway, 3)}`);
  check('Pain triggers the grimace', r.raise.pain > 0.95 && r.raise.squint > 0.8, `pain ${n(r.raise.pain, 2)}, squint ${n(r.raise.squint, 2)}`);
  check('He returns to rest and the grimace clears', r.after.weight === 0 && r.after.fixed === null && r.after.right < 25 && r.after.phase === 'rest', `right arm ${n(r.after.right)} degrees`);
  check('No page errors', errors.length === 0, errors[0] ?? 'none');
} finally {
  await browser.close();
  server.httpServer.close();
}
process.exit(failed ? 1 : 0);
