import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SEAT_HEIGHT } from './poses'

type Vec = [number, number, number]
type Add = (geometry: THREE.BufferGeometry, color: string, position?: Vec, rotation?: Vec) => void

const C = {
  wall: '#cdbda9',
  wallSide: '#c2b19c',
  ceiling: '#b9aa98',
  floor: '#8d8680',
  skirting: '#a99a88',
  wood: '#c8965a',
  woodDark: '#a97843',
  counter: '#e9e4db',
  pad: '#b7b0c6',
  padDark: '#77728a',
  metal: '#8f929b',
  dark: '#3c3c44',
  leaf: '#4f8f3a',
  leafDark: '#3b7330',
  pot: '#7a5a44',
  bottle: '#8c8f99',
  white: '#ece8e1',
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (r1: number, r2: number, h: number, s = 10) => new THREE.CylinderGeometry(r1, r2, h, s)

/**
 * The exam room. Every solid object is merged into one vertex-coloured mesh, so the whole room
 * costs one draw call plus the poster and the glowing strip.
 */
export function buildRoom() {
  const parts: THREE.BufferGeometry[] = []
  const add: Add = (geo, color, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(1, 1, 1),
      ),
    )
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    const base = new THREE.Color(color)
    for (let i = 0; i < n; i++) base.toArray(col, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g)
  }

  // Shell
  const back = -1.75
  add(box(6, 2.75, 0.05), C.wall, [0, 1.375, back])
  add(box(0.05, 2.75, 6), C.wallSide, [-2.1, 1.375, 1.2])
  add(box(0.05, 2.75, 6), C.wallSide, [2.1, 1.375, 1.2])
  add(box(6, 0.05, 6), C.ceiling, [0, 2.75, 1.2])
  add(box(6, 0.05, 6), C.floor, [0, -0.025, 1.2])
  add(box(6, 0.1, 0.02), C.skirting, [0, 0.05, back + 0.035])

  // Exam table, on the patient's right
  const tx = -1.28,
    tz = -0.75
  add(box(0.72, 0.5, 1.5), C.wood, [tx, 0.27, tz])
  add(box(0.02, 0.44, 0.68), C.woodDark, [tx + 0.365, 0.27, tz + 0.36])
  add(box(0.02, 0.44, 0.68), C.woodDark, [tx + 0.365, 0.27, tz - 0.36])
  add(box(0.8, 0.07, 1.6), C.padDark, [tx, 0.56, tz])
  add(box(0.78, 0.11, 1.05), C.pad, [tx, 0.65, tz + 0.27])
  add(box(0.78, 0.11, 0.72), C.pad, [tx, 0.86, tz - 0.5], [0.75, 0, 0])

  // Counter, sink and wall cabinet, on the patient's left
  const cx = 1.32
  add(box(1.3, 0.84, 0.55), C.wood, [cx, 0.44, back + 0.31])
  for (const x of [cx - 0.33, cx + 0.33]) {
    add(box(0.6, 0.74, 0.02), C.woodDark, [x, 0.45, back + 0.59])
    add(box(0.58, 0.72, 0.022), C.wood, [x, 0.45, back + 0.592])
  }
  add(box(0.015, 0.16, 0.02), C.metal, [cx - 0.07, 0.68, back + 0.615])
  add(box(0.015, 0.16, 0.02), C.metal, [cx + 0.07, 0.68, back + 0.615])
  add(box(1.36, 0.05, 0.62), C.counter, [cx, 0.885, back + 0.33])
  add(box(0.42, 0.012, 0.3), C.bottle, [cx + 0.3, 0.912, back + 0.32])
  add(cyl(0.012, 0.012, 0.24, 6), C.metal, [cx + 0.3, 1.03, back + 0.12])
  add(cyl(0.012, 0.012, 0.14, 6), C.metal, [cx + 0.3, 1.145, back + 0.18], [Math.PI / 2, 0, 0])
  add(box(1.3, 0.62, 0.34), C.wood, [cx, 1.72, back + 0.2])
  for (const x of [cx - 0.33, cx + 0.33]) {
    add(box(0.61, 0.58, 0.02), C.woodDark, [x, 1.72, back + 0.375])
    add(box(0.595, 0.565, 0.022), C.wood, [x, 1.72, back + 0.377])
  }
  add(box(0.013, 0.12, 0.02), C.metal, [cx - 0.06, 1.52, back + 0.4])
  add(box(0.013, 0.12, 0.02), C.metal, [cx + 0.06, 1.52, back + 0.4])

  // Soap and lotion
  add(cyl(0.035, 0.04, 0.15, 8), C.bottle, [cx - 0.45, 0.985, back + 0.36])
  add(cyl(0.018, 0.02, 0.03, 6), C.dark, [cx - 0.45, 1.075, back + 0.36])
  add(cyl(0.035, 0.04, 0.17, 8), C.white, [cx - 0.33, 0.995, back + 0.33])
  add(cyl(0.01, 0.01, 0.05, 6), C.dark, [cx - 0.33, 1.105, back + 0.33])
  add(box(0.05, 0.014, 0.02), C.dark, [cx - 0.35, 1.13, back + 0.33])

  // Trailing plant on the cabinet
  const px = cx - 0.42,
    pz = back + 0.25
  add(cyl(0.09, 0.065, 0.13, 8), C.pot, [px, 2.095, pz])
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const leaf = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.OctahedronGeometry(s, 0)
    g.scale(1, 0.35, 0.75)
    add(g, rnd() > 0.5 ? C.leaf : C.leafDark, [x, y, z], [rnd() * 1.4 - 0.7, rnd() * 6, rnd() * 1.4 - 0.7])
  }
  for (let i = 0; i < 16; i++)
    leaf(px + (rnd() - 0.5) * 0.3, 2.19 + rnd() * 0.12, pz + (rnd() - 0.4) * 0.24, 0.05 + rnd() * 0.025)
  for (let v = 0; v < 3; v++)
    for (let i = 0; i < 6 + v * 2; i++) {
      leaf(px - 0.1 + v * 0.1 + (rnd() - 0.5) * 0.04, 2.1 - i * 0.062, back + 0.44 + (rnd() - 0.5) * 0.03, 0.036 + rnd() * 0.014)
    }

  // Rolling stool in the corner
  stool(add, 1.02, -0.6, 0.55)

  // Poster frame
  const fx = -0.92,
    fy = 1.56
  add(box(0.52, 0.7, 0.03), C.wood, [fx, fy, back + 0.04])

  const group = new THREE.Group()
  const room = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  room.receiveShadow = true
  group.add(room)

  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.64), new THREE.MeshLambertMaterial({ map: posterTexture() }))
  poster.position.set(fx, fy, back + 0.058)
  group.add(poster)

  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.05), new THREE.MeshBasicMaterial({ color: '#ffe2ac' }))
  strip.position.set(cx, 1.4, back + 0.3)
  group.add(strip)
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.5),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }),
  )
  glow.position.set(cx, 1.16, back + 0.03)
  group.add(glow)

  // The patient's own seat, separate because it slides away when he stands
  const seatParts = parts.length
  stool(add, 0, 0, SEAT_HEIGHT)
  const seat = new THREE.Mesh(mergeGeometries(parts.slice(seatParts)), room.material)
  seat.castShadow = true
  seat.receiveShadow = true
  group.add(seat)

  return { group, seat }
}

function stool(add: Add, x: number, z: number, h: number) {
  add(cyl(0.2, 0.2, 0.07, 14), C.metal, [x, h - 0.035, z])
  add(cyl(0.17, 0.12, 0.04, 10), C.dark, [x, h - 0.09, z])
  add(cyl(0.028, 0.028, h - 0.2, 8), C.metal, [x, (h - 0.2) / 2 + 0.1, z])
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3
    add(box(0.24, 0.03, 0.035), C.dark, [x + Math.cos(a) * 0.12, 0.085, z + Math.sin(a) * 0.12], [0, -a, 0])
    add(cyl(0.028, 0.028, 0.03, 8), C.dark, [x + Math.cos(a) * 0.235, 0.03, z + Math.sin(a) * 0.235], [Math.PI / 2, 0, a])
  }
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const glowTexture = () =>
  canvasTexture(8, 64, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 64)
    grad.addColorStop(0, 'rgba(255,214,140,.75)')
    grad.addColorStop(1, 'rgba(255,214,140,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 8, 64)
  })

// Simple shoulder drawing: clavicle, scapula and humerus
const posterTexture = () =>
  canvasTexture(256, 356, (g) => {
    g.fillStyle = '#e8e0d4'
    g.fillRect(0, 0, 256, 356)
    const shape = (fill: string, pts: number[][]) => {
      g.beginPath()
      pts.forEach(([a, b, c, d, e, f], i) =>
        i === 0 ? g.moveTo(a, b) : c === undefined ? g.lineTo(a, b) : g.bezierCurveTo(a, b, c, d, e, f),
      )
      g.closePath()
      g.fillStyle = fill
      g.fill()
      g.strokeStyle = '#7d766f'
      g.lineWidth = 2.5
      g.stroke()
    }
    shape('#b3aca4', [
      [112, 122],
      [196, 112],
      [214, 126],
      [190, 250],
      [178, 254],
      [128, 170],
    ])
    shape('#c9c2b9', [
      [98, 84],
      [150, 66, 190, 92, 224, 70],
      [228, 82],
      [192, 106, 150, 84, 104, 102],
    ])
    shape('#d3ccc2', [
      [70, 120],
      [70, 88, 118, 84, 124, 118],
      [128, 142, 112, 150, 108, 166],
      [100, 316],
      [74, 316],
      [78, 166],
      [70, 150, 66, 138, 70, 120],
    ])
    g.strokeStyle = '#98918a'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(134, 136)
    g.lineTo(200, 128)
    g.moveTo(90, 172)
    g.lineTo(88, 306)
    g.stroke()
  })
