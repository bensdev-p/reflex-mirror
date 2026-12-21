// Runs inside the card's sandboxed frame, before the card. It provides the parts of Anki's
// reviewer page that card templates rely on. It cannot reach the rest of Reflex.
;(() => {
  const tell = (message) => window.parent.postMessage({ card: message }, '*')

  // A sandboxed page has no storage, and reading it throws. Templates expect it to work.
  for (const name of ['localStorage', 'sessionStorage']) {
    const values = new Map()
    Object.defineProperty(window, name, {
      value: {
        getItem: (key) => values.get(String(key)) ?? null,
        setItem: (key, value) => void values.set(String(key), String(value)),
        removeItem: (key) => void values.delete(String(key)),
        clear: () => values.clear(),
        key: (index) => [...values.keys()][index] ?? null,
        get length() {
          return values.size
        },
      },
    })
  }

  window.pycmd = window.bridgeCommand = () => false
  window.onUpdateHook = []
  window.onShownHook = []

  /** Draws the masks of Anki's built-in image occlusion cards. */
  function drawMasks(hidden) {
    const container = document.getElementById('image-occlusion-container')
    const canvas = document.getElementById('image-occlusion-canvas')
    const image = container?.querySelector('img')
    if (!canvas || !image?.naturalWidth) return
    container.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`
    // Keep tall images on screen without distorting them.
    const room = (window.innerHeight * 0.8) / cardZoom()
    container.style.maxWidth = `${(room * image.naturalWidth) / image.naturalHeight}px`
    const width = (canvas.width = image.naturalWidth)
    const height = (canvas.height = image.naturalHeight)
    const draw = canvas.getContext('2d')
    const style = getComputedStyle(canvas)
    const setting = (name, fallback) => style.getPropertyValue(name).trim() || fallback
    const thickness = width / Math.max(canvas.clientWidth, 1)

    const paint = (selector, fill, border) => {
      const [size, color] = border.split(/\s+/)
      for (const { dataset } of document.querySelectorAll(selector)) {
        if (!dataset.shape) continue
        if (selector === '.cloze-inactive' && dataset.occludeinactive !== '1') continue
        const x = (parseFloat(dataset.left) || 0) * width
        const y = (parseFloat(dataset.top) || 0) * height
        draw.save()
        draw.translate(x, y)
        draw.rotate(((parseFloat(dataset.angle) || 0) * Math.PI) / 180)
        draw.fillStyle = dataset.fill && selector === '.cloze-inactive' ? dataset.fill : fill
        draw.strokeStyle = color
        draw.lineWidth = parseFloat(size) * thickness
        draw.beginPath()
        if (dataset.shape === 'rect') {
          draw.rect(0, 0, dataset.width * width, dataset.height * height)
        } else if (dataset.shape === 'ellipse') {
          const rx = dataset.rx * width
          const ry = dataset.ry * height
          draw.ellipse(rx, ry, rx, ry, 0, 0, Math.PI * 2)
        } else if (dataset.shape === 'polygon') {
          const points = dataset.points.split(' ').map((point) => point.split(',').map(Number))
          const left = Math.min(...points.map((point) => point[0]))
          const top = Math.min(...points.map((point) => point[1]))
          for (const [px, py] of points) draw.lineTo((px - left) * width, (py - top) * height)
          draw.closePath()
        } else if (dataset.shape === 'text') {
          const scale = parseFloat(dataset.scale) || 1
          const fontSize = (parseFloat(dataset.fontSize) || 0.05) * height * scale
          const lines = dataset.text.split('\n')
          draw.font = `${fontSize}px Arial`
          draw.textBaseline = 'top'
          draw.fillStyle = '#fff'
          draw.fillRect(0, 0, Math.max(...lines.map((line) => draw.measureText(line).width)) + 6, lines.length * fontSize * 1.2)
          draw.fillStyle = dataset.fill || '#000'
          lines.forEach((line, i) => draw.fillText(line, 3, i * fontSize * 1.2))
        }
        if (dataset.shape !== 'text') {
          draw.fill()
          draw.stroke()
        }
        draw.restore()
      }
    }
    if (hidden) return
    paint('.cloze', setting('--active-shape-color', '#ff8e8e'), setting('--active-shape-border', '1px #212121'))
    paint('.cloze-inactive', setting('--inactive-shape-color', '#ffeba2'), setting('--inactive-shape-border', '1px #212121'))
    paint('.cloze-highlight', setting('--highlight-shape-color', '#ff8e8e00'), setting('--highlight-shape-border', '1px #ff8e8e'))
  }

  window.anki = {
    imageOcclusion: {
      setup() {
        const image = document.querySelector('#image-occlusion-container img')
        const toggle = document.getElementById('toggle')
        let hidden = false
        const draw = () => {
          drawMasks(hidden)
          report()
        }
        if (image?.complete) requestAnimationFrame(draw)
        image?.addEventListener('load', draw)
        if (toggle && !document.querySelector('[data-occludeinactive="1"]')) toggle.style.display = 'none'
        toggle?.addEventListener('click', () => {
          hidden = !hidden
          draw()
        })
      },
    },
  }

  const page = () => document.scrollingElement
  const cardZoom = () => parseFloat(getComputedStyle(document.body).zoom) || 1
  const report = () => tell({ more: page().scrollHeight - page().clientHeight > 8 })

  window.playCardAudio = () => tell({ audio: true })

  document.addEventListener(
    'click',
    (event) => {
      // Links must not take the card away. Their own click handlers still run.
      if (event.target.closest?.('a')) event.preventDefault()
      requestAnimationFrame(report)
    },
    true,
  )

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !event.data?.scroll) return
    const { scrollTop, clientHeight, scrollHeight } = page()
    const atEnd = scrollTop + clientHeight >= scrollHeight - 8
    page().scrollTo({ top: atEnd ? 0 : scrollTop + clientHeight * 0.8, behavior: 'smooth' })
  })

  window.addEventListener('load', () => {
    for (const hook of [...window.onUpdateHook, ...window.onShownHook]) hook()
    document.getElementById('answer')?.scrollIntoView()
    report()
  })
  window.reportCardSize = report
})()
