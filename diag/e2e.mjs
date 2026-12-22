import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
const wav = resolve('diag/talk.wav')
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] })
const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage()
p.on('console', (m) => console.log('console', m.text())); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('websocket', (w) => { console.log('ws', w.url()); w.on('close', () => console.log('ws closed')); w.on('framereceived', (f) => w.url().includes('listen') && console.log('got', f.payload)) })
await p.goto('http://127.0.0.1:5173/#/home'); const t0 = Date.now(); let last = ''
while (Date.now() - t0 < 38000) { const s = await p.evaluate(() => location.hash + ' ' + (document.querySelector('p[role=status]')?.textContent ?? '-')); if (s !== last) console.log(((Date.now() - t0) / 1000).toFixed(1), (last = s)); await p.waitForTimeout(100) }
await b.close()
