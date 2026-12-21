import mathjaxUrl from 'mathjax/es5/tex-svg-full.js?url'
import type { AnkiCard, Settings } from '../lib/api'
import runtime from './runtime.js?raw'

/** The parts of Anki's own page style that card templates build on. */
const base = `
html { color-scheme: normal; }
body { margin: 0; padding: 14px; box-sizing: border-box; display: flex; flex-direction: column; overflow-wrap: break-word; }
#qa { margin: auto 0; }
body.nightMode { background-color: #2c2c2c; color: #fcfcfc; }
hr { background-color: #737373; margin: 1em 0; border: none; height: 1px; }
img { max-width: 100%; }
li { text-align: start; }
pre { text-align: left; white-space: pre-wrap; }
button { margin: 1em .5em; font-size: inherit; }
.nightMode button { background: #454545; color: #fcfcfc; border: 1px solid #6b6b6b; border-radius: 6px; padding: .2em .7em; }
.nightMode a { color: #8ab4f8; }
.nightMode .latex, .nightMode img.drawing { filter: invert(1) hue-rotate(180deg); }
.nightMode .replay { font: inherit; border: 1px solid currentColor; border-radius: 99px; background: none; color: inherit; margin: .2em; }
#image-occlusion-container { position: relative; margin: 0 auto; }
#image-occlusion-container img, #image-occlusion-canvas { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; }
::-webkit-scrollbar { width: 5px; }
::-webkit-scrollbar-thumb { background: rgb(255 255 255 / .3); border-radius: 9px; }
`

/** Lets the reflection through and swaps the main colors for the mirror's. */
const mirrorColors = `
html, body.card.card { background: transparent !important; color: #f5f5f7 !important; }
.card .cloze { color: #75d6c2 !important; }
.nightMode a { color: #75d6c2; }
.nightMode button { background: rgb(255 255 255 / .12); border-color: rgb(255 255 255 / .25); color: #f5f5f7; }
.nightMode .replay { background: none; }
`

/** Builds the page for one side of a card. It must only be shown inside `CardFrame`. */
export function cardDocument(
  card: AnkiCard,
  { cardColors, cardZoom }: Pick<Settings, 'cardColors' | 'cardZoom'>,
  origin = window.location.origin,
) {
  const html = card.html
    .replace(/\[anki:play:[qa]:\d+\]/g, '<button class="replay" onclick="playCardAudio()">Play sound</button>')
    // There is no keyboard at the mirror, so cards that ask for typing are answered out loud.
    .replace(/\[\[type:[^\]]+\]\]/g, '')
  const math = /\\\(|\\\[/.test(html)
    ? `<script>
MathJax = {
  tex: { displayMath: [['\\\\[', '\\\\]']], processEscapes: false, processEnvironments: false, packages: { '[+]': ['noerrors', 'mathtools', 'mhchem'] } },
  options: { enableMenu: false },
  startup: { pageReady: () => MathJax.startup.defaultPageReady().then(reportCardSize) },
}
</script><script src="${new URL(mathjaxUrl, origin).href}"></script>`
    : ''
  // Cards may run their own scripts, but only reach media from Anki and images on the web.
  const policy = [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' ${origin}`,
    `style-src 'unsafe-inline' ${origin}`,
    `img-src ${origin} https: data: blob:`,
    `media-src ${origin} data:`,
    `font-src ${origin} data:`,
  ].join('; ')
  return `<!doctype html>
<html class="night-mode"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<base href="${origin}/api/anki/media/">
<style>${base}
body { zoom: ${cardZoom}; min-height: calc(100vh / ${cardZoom}); }
img { max-height: calc(90vh / ${cardZoom}); }</style>
<script>${runtime}</script>${math}</head>
<body class="card card${card.template} nightMode night_mode"><div id="qa">${html}</div>
${cardColors === 'mirror' ? `<style>${mirrorColors}</style>` : ''}</body></html>`
}
