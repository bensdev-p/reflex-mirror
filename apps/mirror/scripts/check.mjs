/**
 * Proves that joint control coexists with TalkingHead's idle and speech animation.
 * Every patient is checked, side by side, in Chrome with a stepped clock, so results do not depend on this computer's speed.
 *
 *   npm run test:patient        (set CHROME=/path/to/chrome if it is not found)
 */
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({
  root,
  configFile: `${root}/vite.config.ts`,
  server: { port: 5189, strictPort: true, hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const dir = new URL('../../../content/cases/', import.meta.url)
const cases = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir))))
let failed = 0

async function checkCase(theCase) {
  const lines = []
  const check = (name, ok, detail) => {
    if (!ok) failed++
    lines.push(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${detail})`)
  }

  const page = await browser.newPage({ viewport: { width: 900, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('http://127.0.0.1:5189/#/home')
  const r = await page.evaluate(
    async ({ SORE, id }) => {
      const GOOD = SORE === 'Left' ? 'Right' : 'Left'
      const { ExamRoom } = await import('/src/patient/examRoom.ts')
      const { stationById } = await import('/src/lib/stations.ts')
      const host = document.body.appendChild(document.createElement('div'))
      host.style.cssText = 'width:900px;height:900px'
      const R = await ExamRoom.open(host, stationById(id), new AbortController().signal)
      const P = R.patient,
        X = P.exam,
        H = P.head
      R.renderer.setAnimationLoop(null)
      R.renderer.render = () => {} // only the skeleton and face matter here
      const command = (request) => X.command({ side: 'bilateral', requestedRange: 'maximum', ...request })
      const DT = 1000 / 30
      const morph = (n) => H.mtAvatar[n].applied
      const visemes = () => Math.max(...H.visemeNames.map((v) => morph(`viseme_${v}`)))
      const run = (ms, each) => {
        for (let t = 0; t < ms; t += DT) {
          R.step(DT)
          each?.(t)
        }
      }
      const out = {}

      // 1. Idle motion is alive, and the arms are the library's own when the exam is off
      let headMin = 9,
        headMax = -9,
        breath = 0,
        blink = 0
      R.stand()
      run(2500)
      run(15000, () => {
        const y = H.objectHead.quaternion.y
        headMin = Math.min(headMin, y)
        headMax = Math.max(headMax, y)
        breath = Math.max(breath, morph('chestInhale'))
        blink = Math.max(blink, morph('eyeBlinkLeft'))
      })
      out.idle = { head: headMax - headMin, breath, blink, weight: Math.max(X.arms.Left.weight, X.arms.Right.weight) }

      // 2. Ten full raises while he is speaking: angle error, limit and face
      let err = 0,
        over = 0,
        mouth = 0,
        pain = 0,
        squint = 0,
        frames = 0,
        blinks = 0,
        reach = 9e9,
        peakAt = 0,
        band = [999, 0],
        easedTo = 0,
        heldSway = [9, -9],
        jump = 0,
        last = null
      const text = P.lines.onset
      for (let i = 0; i < 10; i++) {
        command({ action: i % 2 ? 'shoulder_abduction' : 'shoulder_flexion' })
        peakAt = 0
        let most = 0
        let spoke = 0
        for (let t = 0; X.busy && t < 20000; t += DT) {
          if (t >= spoke) {
            // same call the page uses, but silent and on the stepped clock
            text.words.forEach((w, j) => {
              const v = H.lipsyncWordsToVisemes(H.lipsyncPreProcessText(w, 'en'), 'en')
              v.visemes.forEach((n, m) => {
                const at = H.animClock + text.wtimes[j] + m * 70
                H.animQueue.push({
                  template: { name: 'viseme' },
                  ts: [at - 40, at + 20, at + 110],
                  vs: { [`viseme_${n}`]: [null, 0.6, 0] },
                })
              })
            })
            H.speakWithHands(0, 1) // force the library's hand gestures on top as well
            spoke = t + 5000
          }
          R.step(DT)
          frames++
          for (const s of ['Left', 'Right']) {
            const a = X.arms[s],
              real = X.measure(s)
            if (a.weight > 0.995) err = Math.max(err, Math.abs(real - a.angle))
            if (a.weight > 0.995) over = Math.max(over, real - X.finding(s).range)
          }
          const now = X.measure(SORE)
          if (last !== null) jump = Math.max(jump, Math.abs(now - last))
          last = now
          mouth = Math.max(mouth, X.phase === 'hold' ? visemes() : 0)
          const sore = X.arms[SORE]
          if (sore.weight === 1 && sore.pain > most) {
            most = sore.pain
            peakAt = sore.angle
          }
          if (sore.pain > 0.02 && sore.angle < 125) band = [Math.min(band[0], sore.angle), Math.max(band[1], sore.angle)]
          if (X.phase === 'hold') easedTo = Math.max(easedTo, sore.pain)
          pain = Math.max(pain, X.pain)
          if (X.pain > 0.95) squint = Math.max(squint, morph('eyeSquintRight'))
          if (X.phase === 'hold') {
            reach = Math.min(reach, X.measure('Left') - X.finding('Left').range, X.measure('Right') - X.finding('Right').range)
            const y = H.objectHead.quaternion.y
            heldSway = [Math.min(heldSway[0], y), Math.max(heldSway[1], y)]
          }
        }
      }
      out.raise = { peakAt, band, easedTo, err, over, mouth, pain, squint, frames, reach, sway: heldSway[1] - heldSway[0], jump }

      // 3. Every movement in the case, both arms, plus a stop at the first pain and a change of mind part way
      out.moves = {}
      for (const action of Object.keys(X.findings.Left)) {
        let worst = 0,
          wrongSide = 0
        const end = {}
        command({ action })
        for (let t = 0; X.busy && t < 20000; t += DT) {
          R.step(DT)
          for (const s of ['Left', 'Right'])
            if (X.arms[s].weight === 1) worst = Math.max(worst, Math.abs(X.measure(s) - X.arms[s].angle))
          if (X.phase === 'hold') for (const s of ['Left', 'Right']) end[s] = X.measure(s)
        }
        command({ action, side: GOOD.toLowerCase() })
        for (let t = 0; t < 1500; t += DT) {
          R.step(DT)
          wrongSide = Math.max(wrongSide, X.arms[SORE].weight)
        }
        X.stop()
        run(5000)
        out.moves[action] = {
          worst,
          wrongSide,
          sore: [end[SORE], X.findings[SORE][action].range],
          good: [end[GOOD], X.findings[GOOD][action].range],
        }
      }
      const side = SORE.toLowerCase()
      let said = 0,
        stuck = 0
      X.addEventListener('stuck', () => {
        stuck++
      })
      X.addEventListener(
        'hurts',
        () => {
          said++
        },
        { once: true },
      )
      command({ action: 'shoulder_flexion', side, requestedRange: 'until_pain' })
      run(4000)
      out.until = X.measure(SORE)
      out.said = said
      out.stuckEarly = stuck
      command({ action: 'external_rotation', side })
      out.changed = { action: null, angle: 0 }
      for (let t = 0; X.busy && t < 20000; t += DT) {
        R.step(DT)
        if (X.phase === 'hold') out.changed = { action: X.action, angle: X.measure(SORE) }
      }
      stuck = 0
      command({ action: 'shoulder_abduction' })
      for (let t = 0; X.busy && t < 20000; t += DT) R.step(DT)
      out.stuck = stuck
      command({ action: 'shoulder_flexion', side })
      X.stop()

      // 4. The library plans weight shifts up to 20 s ahead. One planned while he sat must not sit him down again
      const hipHeight = () => H.objectHips.position.y
      out.stays = 0
      for (let i = 0; i < 4; i++) {
        R.sit()
        run(4000 + i * 3000)
        const low = hipHeight()
        R.stand()
        run(3000)
        const high = hipHeight()
        run(22000, () => {
          out.stays = Math.max(out.stays, (high - hipHeight()) / (high - low))
        })
      }

      // 5. Afterwards he returns to the same rest, with the grimace gone
      run(6000)
      out.after = { weight: X.arms[SORE].weight, sore: X.measure(SORE), fixed: H.getFixedValue('browDownLeft'), phase: X.phase }
      out.findings = X.findings[SORE]
      // 6. The microphone stays muted until he is done, also when one line comes right after another
      const [first, second] = [P.lines.okay, P.lines.painless]
      void P.say('okay')
      await new Promise((resolve) => setTimeout(resolve, first.sound.duration * 1000 + 130))
      const began = performance.now()
      await P.say('painless')
      out.spoke = (performance.now() - began) / 1000 - second.sound.duration

      out.heard = Object.values(P.lines).every((line) => line.sound?.duration > 0.3)
      return out
    },
    { SORE: theCase.sore === 'left' ? 'Left' : 'Right', id: theCase.id },
  )
  const n = (x, d = 1) => Number(x).toFixed(d)
  check(
    'Idle motion runs (head, breathing, blinking)',
    r.idle.head > 0.02 && r.idle.breath > 0.3 && r.idle.blink > 0.8,
    `head ${n(r.idle.head, 3)}, breath ${n(r.idle.breath, 2)}, blink ${n(r.idle.blink, 2)}`,
  )
  check('Exam leaves the arms alone at rest', r.idle.weight === 0, `weight ${r.idle.weight}`)
  check(
    'Arm follows the commanded angle over 10 raises',
    r.raise.err < 3,
    `worst error ${n(r.raise.err)} degrees in ${r.raise.frames} frames`,
  )
  check('Range limit is never passed', r.raise.over < 1.5, `worst overshoot ${n(r.raise.over)} degrees`)
  check('Both arms reach the full range in the case', r.raise.reach > -3, `${n(-r.raise.reach)} degrees short at worst`)
  const { from, to, after = 1 } = r.findings.shoulder_abduction.pain
  const frame = 2 // pain is worked out one frame before the angle is read, under 2 degrees of travel
  if (after < 1) {
    check(
      'Pain sits in its band and eases above it',
      r.raise.band[0] >= from - frame && r.raise.peakAt > from + 15 && r.raise.peakAt < to - 5 && r.raise.easedTo < 0.2,
      `starts at ${n(r.raise.band[0])}, peaks near ${n(r.raise.peakAt)}, ${n(r.raise.easedTo, 2)} left at the top`,
    )
    check('He never says the joint is stuck', r.stuck === 0, `${r.stuck} times`)
  } else {
    check(
      'Pain starts late and stays to the end of the movement',
      r.raise.band[0] >= from - frame && r.raise.easedTo > 0.95,
      `starts at ${n(r.raise.band[0])}, ${n(r.raise.easedTo, 2)} at the end`,
    )
    check('He says once that the joint is stuck, only at its limit', r.stuck === 1 && r.stuckEarly === 0, `${r.stuck} time`)
  }
  for (const [name, m] of Object.entries(r.moves)) {
    check(
      `${name} matches the case on both sides`,
      m.worst < 3 && m.wrongSide === 0 && [m.sore, m.good].every(([got, want]) => Math.abs(got - want) < 3),
      `sore ${n(m.sore[0])} of ${m.sore[1]}, other ${n(m.good[0])} of ${m.good[1]}, worst error ${n(m.worst)}`,
    )
  }
  const lift = r.findings.shoulder_flexion.pain
  check(
    '"Until it hurts" stops just after the pain starts',
    r.until > lift.from && r.until < lift.from + 15 && r.said === 1,
    `${n(r.until)} degrees, says it hurts: ${r.said === 1}`,
  )
  check(
    'A new request part way lowers the arm first, then does it',
    r.changed.action === 'external_rotation' && Math.abs(r.changed.angle - r.findings.external_rotation.range) < 5,
    `${n(r.changed.angle)} degrees`,
  )
  check('No sudden jumps in the sore arm', r.raise.jump < 8, `largest step ${n(r.raise.jump)} degrees per frame at 30 fps`)
  check('Mouth keeps moving while the arm is held', r.raise.mouth > 0.35, `viseme ${n(r.raise.mouth, 2)}`)
  check('Head keeps moving while the arm is held', r.raise.sway > 0.01, `sway ${n(r.raise.sway, 3)}`)
  check(
    'Pain triggers the grimace',
    r.raise.pain > 0.95 && r.raise.squint > 0.8,
    `pain ${n(r.raise.pain, 2)}, squint ${n(r.raise.squint, 2)}`,
  )
  check('He stays standing once asked to stand', r.stays < 0.1, `sank ${n(r.stays * 100, 0)}% of the way to the seat`)
  check(
    'He returns to rest and the grimace clears',
    r.after.weight === 0 && r.after.fixed === null && r.after.sore < 25 && r.after.phase === 'rest',
    `sore arm ${n(r.after.sore)} degrees`,
  )
  check('No page errors', errors.length === 0, errors[0] ?? 'none')
  check('He counts as talking until the sound is over', r.spoke > 0, `${n(r.spoke, 2)} seconds longer`)
  check('Every line has its recording', r.heard, `${Object.keys(theCase.lines).length} lines`)
  await page.close()
  console.log(`\n${theCase.id}\n${lines.join('\n')}`)
}

try {
  await Promise.all(cases.map(checkCase))
} finally {
  await browser.close()
  await server.close()
}
process.exit(failed ? 1 : 0)
