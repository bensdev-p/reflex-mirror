/**
 * Builds apps/mirror/public/patient/patient.glb, the low-poly standardized patient.
 *
 * Everything is generated from CC0 / MIT sources, so the result can be shipped freely:
 *   - MakeHuman base mesh and body targets (CC0), from makehumancommunity/mpfb2
 *   - TalkingHead rig, skin weights and face targets (CC0 / MIT), from met4citizen/TalkingHead
 *
 * Usage:
 *   git clone --depth 1 https://github.com/makehumancommunity/mpfb2 <mpfb2>
 *   git clone --depth 1 https://github.com/met4citizen/TalkingHead <talkinghead>
 *   unzip <talkinghead>/blender/MPFB/talkinghead-targets.zip -d <targets>
 *   node apps/mirror/scripts/build-patient.mjs <mpfb2> <talkinghead> <targets>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import path from 'node:path'
import * as THREE from 'three'
import { Document, NodeIO } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'

const mirror = new URL('../', import.meta.url)
const { colors: COLORS, hairShades: HAIR_SHADES } = JSON.parse(readFileSync(new URL('src/patient/palette.json', mirror)))
const [mpfbDir, thDir, faceDir, outFile = new URL('public/patient/patient.glb', mirror)] = process.argv.slice(2)
if (!mpfbDir || !thDir || !faceDir) {
  console.error('Usage: build-patient.mjs <mpfb2> <TalkingHead> <face targets> [out.glb]')
  process.exit(1)
}
await MeshoptSimplifier.ready

// ---------------------------------------------------------------- look

const HEAD_SCALE = 1.24 // The mockups have a slightly oversized head
const HAND_SCALE = 1.16

const BODY_TARGETS = {
  'macrodetails/caucasian-male-young': 1,
  'macrodetails/universal-male-young-averagemuscle-averageweight': 0.3,
  'macrodetails/universal-male-young-maxmuscle-averageweight': 0.7,
  'eyes/l-eye-scale-incr': 0.9,
  'eyes/r-eye-scale-incr': 0.9,
  'head/head-square': 0.35,
  'chin/chin-width-incr': 0.4,
  'nose/nose-scale-horiz-incr': 0.35,
  'nose/nose-scale-depth-incr': 0.3,
  'neck/neck-scale-horiz-incr': 0.35,
}

const FACE_TARGETS = [
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'eyeLookDownLeft',
  'eyeLookDownRight',
  'eyeLookInLeft',
  'eyeLookInRight',
  'eyeLookOutLeft',
  'eyeLookOutRight',
  'eyeLookUpLeft',
  'eyeLookUpRight',
  'eyeSquintLeft',
  'eyeSquintRight',
  'eyeWideLeft',
  'eyeWideRight',
  'jawForward',
  'jawLeft',
  'jawRight',
  'jawOpen',
  'mouthClose',
  'mouthFunnel',
  'mouthPucker',
  'mouthLeft',
  'mouthRight',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthFrownLeft',
  'mouthFrownRight',
  'mouthDimpleLeft',
  'mouthDimpleRight',
  'mouthStretchLeft',
  'mouthStretchRight',
  'mouthRollLower',
  'mouthRollUpper',
  'mouthShrugLower',
  'mouthShrugUpper',
  'mouthPressLeft',
  'mouthPressRight',
  'mouthLowerDownLeft',
  'mouthLowerDownRight',
  'mouthUpperUpLeft',
  'mouthUpperUpRight',
  'browDownLeft',
  'browDownRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'cheekPuff',
  'cheekSquintLeft',
  'cheekSquintRight',
  'noseSneerLeft',
  'noseSneerRight',
  'tongueOut',
  'viseme_sil',
  'viseme_PP',
  'viseme_FF',
  'viseme_TH',
  'viseme_DD',
  'viseme_kk',
  'viseme_CH',
  'viseme_SS',
  'viseme_nn',
  'viseme_RR',
  'viseme_aa',
  'viseme_E',
  'viseme_I',
  'viseme_O',
  'viseme_U',
]

// ---------------------------------------------------------------- sources

const DM = 0.1 // MakeHuman works in decimetres
const data = path.join(mpfbDir, 'src/mpfb/data')
const V = [] // THREE.Vector3 per MakeHuman vertex
const groups = {} // name -> triangles [a,b,c]
{
  let g = null
  for (const line of readFileSync(path.join(data, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p[0] === 'v') V.push(new THREE.Vector3(+p[1] * DM, +p[2] * DM, +p[3] * DM))
    else if (p[0] === 'g') g = groups[p[1]] ??= []
    else if (p[0] === 'f') {
      const f = p.slice(1).map((s) => parseInt(s, 10) - 1)
      for (let i = 2; i < f.length; i++) g.push([f[0], f[i - 1], f[i]])
    }
  }
}
const parseTarget = (txt) =>
  txt
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
      return [i, x * DM, y * DM, z * DM]
    })
for (const [name, w] of Object.entries(BODY_TARGETS)) {
  const t = parseTarget(gunzipSync(readFileSync(path.join(data, `targets/${name}.target.gz`))).toString())
  for (const [i, x, y, z] of t) V[i].add(new THREE.Vector3(x, y, z).multiplyScalar(w))
}

const skel = JSON.parse(readFileSync(path.join(thDir, 'blender/MPFB/talkinghead.mpfbskel'), 'utf8')).bones
const cubes = JSON.parse(readFileSync(path.join(data, 'mesh_metadata/basemesh_vertex_groups.json'), 'utf8'))
const inGroup = (name) => cubes[name].flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k))

// Bones that only exist to deform a realistic body are folded into their parents
const FOLD = {
  LeftBreast: 'Spine1',
  RightBreast: 'Spine1',
  LeftButtock: 'LeftUpLeg',
  RightButtock: 'RightUpLeg',
  LeftOrbicularisTop: 'Head',
  LeftOrbicularisBottom: 'Head',
  RightOrbicularisTop: 'Head',
  RightOrbicularisBottom: 'Head',
  Jaw: 'Head',
}
const W = V.map(() => ({}))
{
  const mhw = JSON.parse(readFileSync(path.join(thDir, 'blender/MPFB/talkinghead.mhw'), 'utf8')).weights
  for (const [bone, list] of Object.entries(mhw)) {
    const b = FOLD[bone] ?? bone
    for (const [i, w] of list) if (w > 0) W[i][b] = (W[i][b] ?? 0) + w
  }
}
const sumW = (i, re) => Object.entries(W[i]).reduce((s, [b, w]) => s + (re.test(b) ? w : 0), 0)

// ---------------------------------------------------------------- stylize

const mean = (idx) => idx.reduce((s, i) => s.add(V[i]), new THREE.Vector3()).divideScalar(idx.length)
const growth = V.map(() => 1) // Local scale, also applied to the face targets
function scaleAround(pivot, re, s) {
  V.forEach((v, i) => {
    const t = Math.min(1, sumW(i, re))
    if (!t) return
    const k = 1 + (s - 1) * t
    v.sub(pivot).multiplyScalar(k).add(pivot)
    growth[i] *= k
  })
}
const headRe = /^(Head|LeftEye|RightEye)/
scaleAround(mean(inGroup('joint-neck')).add(new THREE.Vector3(0, 0.02, 0)), /^(Head$|HeadTop|LeftEye|RightEye)/, HEAD_SCALE)
scaleAround(mean(inGroup('joint-l-hand')), /^LeftHand/, HAND_SCALE)
scaleAround(mean(inGroup('joint-r-hand')), /^RightHand/, HAND_SCALE)

// Put the soles on the floor
const floor = Math.min(...inGroup('body').map((i) => V[i].y))
V.forEach((v) => {
  v.y -= floor
})

const morphs = FACE_TARGETS.map((name) => {
  const m = new Map()
  for (const [i, x, y, z] of parseTarget(readFileSync(path.join(faceDir, `final-talkinghead/${name}.target`), 'utf8'))) {
    m.set(i, new THREE.Vector3(x, y, z).multiplyScalar(growth[i]))
  }
  return m
})

// ---------------------------------------------------------------- skeleton

// Blender (Z up) to glTF (Y up)
const b2g = (a) => new THREE.Vector3(a[0], a[2], -a[1])
function anchor(s) {
  const p =
    s.strategy === 'CUBE'
      ? mean(inGroup(s.cube_name))
      : s.strategy === 'MEAN'
        ? mean(s.vertex_indices)
        : V[s.vertex_index].clone()
  return s.offset ? p.add(b2g(s.offset)) : p
}
const bones = {} // name -> { parent, world, pos }
for (const [name, b] of Object.entries(skel)) {
  if (FOLD[name] || /(_End|4)$/.test(name)) continue
  const head = anchor(b.head)
  const y = anchor(b.tail).sub(head).normalize()
  const ref = b2g(b.roll_reference_z)
  const z = ref.addScaledVector(y, -ref.dot(y)).normalize()
  const x = new THREE.Vector3().crossVectors(y, z)
  const world = new THREE.Matrix4().makeBasis(x, y, z).setPosition(head)
  bones[name] = { parent: b.parent || null, world, pos: head }
}
const boneNames = []
;(function visit(parent) {
  for (const n of Object.keys(bones))
    if ((bones[n].parent || null) === parent) {
      boneNames.push(n)
      visit(n)
    }
})(null)
const J = (n) => bones[n].pos

// ---------------------------------------------------------------- mesh parts

// A part is an indexed mesh: { pos, w (weights), mo (morph deltas), tris, colors (one per triangle) }
const newPart = () => ({ pos: [], w: [], mo: [], tris: [], colors: [] })

function extract(tris, offset = 0) {
  const part = newPart()
  const map = new Map()
  const nor = new Map()
  if (offset) {
    for (const t of tris) {
      const n = new THREE.Vector3().subVectors(V[t[1]], V[t[0]]).cross(new THREE.Vector3().subVectors(V[t[2]], V[t[0]]))
      for (const i of t) nor.set(i, (nor.get(i) ?? new THREE.Vector3()).add(n))
    }
  }
  for (const t of tris) {
    part.tris.push(
      t.map((i) => {
        if (!map.has(i)) {
          map.set(i, part.pos.length)
          const p = V[i].clone()
          if (offset) p.addScaledVector(nor.get(i).normalize(), typeof offset === 'function' ? offset(V[i], i) : offset)
          part.pos.push(p)
          part.w.push(W[i])
          part.mo.push(morphs.map((m) => m.get(i) ?? null))
        }
        return map.get(i)
      }),
    )
  }
  return part
}

// Decimate to a triangle budget. `features` returns extra numbers per vertex that should survive.
function simplify(part, target, features = null) {
  const n = part.pos.length
  const pos = new Float32Array(n * 3)
  part.pos.forEach((p, i) => p.toArray(pos, i * 3))
  const idx = new Uint32Array(part.tris.flat())
  let res
  if (features) {
    const f = part.pos.map((p, i) => features(p, i))
    const k = f[0].length
    ;[res] = MeshoptSimplifier.simplifyWithAttributes(
      idx,
      pos,
      3,
      new Float32Array(f.flat()),
      k,
      new Array(k).fill(1),
      null,
      target * 3,
      1,
    )
  } else {
    ;[res] = MeshoptSimplifier.simplify(idx, pos, 3, target * 3, 1)
  }
  const out = newPart()
  const map = new Map()
  for (let i = 0; i < res.length; i += 3) {
    out.tris.push(
      [res[i], res[i + 1], res[i + 2]].map((v) => {
        if (!map.has(v)) {
          map.set(v, out.pos.length)
          out.pos.push(part.pos[v].clone())
          out.w.push(part.w[v])
          out.mo.push(part.mo[v])
        }
        return map.get(v)
      }),
    )
  }
  return out
}
// Cut a part along f(point) = 0 and keep the positive side, for clean hems instead of zigzags
function clip(part, f) {
  const out = { ...newPart(), pos: [...part.pos], w: [...part.w], mo: [...part.mo] }
  const d = part.pos.map(f)
  const cut = new Map()
  const mix = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    if (!cut.has(key)) {
      const t = d[a] / (d[a] - d[b])
      const w = {}
      for (const [n, x] of Object.entries(out.w[a])) w[n] = (w[n] ?? 0) + x * (1 - t)
      for (const [n, x] of Object.entries(out.w[b])) w[n] = (w[n] ?? 0) + x * t
      cut.set(key, out.pos.length)
      out.pos.push(out.pos[a].clone().lerp(out.pos[b], t))
      out.w.push(w)
      out.mo.push(out.mo[a])
    }
    return cut.get(key)
  }
  for (const t of part.tris) {
    const poly = []
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3]
      if (d[a] >= 0) poly.push(a)
      if (d[a] >= 0 !== d[b] >= 0) poly.push(mix(a, b))
    }
    for (let i = 2; i < poly.length; i++) out.tris.push([poly[0], poly[i - 1], poly[i]])
  }
  return out
}
const centre = (p, t) => new THREE.Vector3().add(p.pos[t[0]]).add(p.pos[t[1]]).add(p.pos[t[2]]).divideScalar(3)
const paint = (part, fn) => {
  part.colors = part.tris.map((t) => (typeof fn === 'function' ? fn(centre(part, t), t) : fn))
  return part
}
function rigid(geo, bone, matrix, color) {
  const g = geo.index ? geo : geo
  const p = newPart()
  const a = g.attributes.position
  for (let i = 0; i < a.count; i++) {
    p.pos.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(matrix))
    p.w.push({ [bone]: 1 })
    p.mo.push(null)
  }
  const ix = g.index ? g.index.array : a.count
  const count = g.index ? ix.length : ix
  for (let i = 0; i < count; i += 3) p.tris.push(g.index ? [ix[i], ix[i + 1], ix[i + 2]] : [i, i + 1, i + 2])
  return paint(p, color)
}

// Where along an arm (0 = shoulder, 1 = elbow, 2 = wrist) is this point?
function armT(p) {
  const s = p.x > 0 ? 'Left' : 'Right'
  const a = J(`${s}Arm`),
    b = J(`${s}ForeArm`)
  const d = new THREE.Vector3().subVectors(b, a)
  return new THREE.Vector3().subVectors(p, a).dot(d) / d.lengthSq()
}
const isArm = (i) => sumW(i, /(Arm|Hand)/) > 0.5
const triMean = (t) => new THREE.Vector3().add(V[t[0]]).add(V[t[1]]).add(V[t[2]]).divideScalar(3)

const neckY = J('Neck').y
const collarY = neckY - 0.012
const hipY = J('LeftUpLeg').y
const hemY = hipY - 0.03
const waistY = hipY + 0.05
const SLEEVE = 0.66
const ankleY = J('LeftFoot').y + 0.02

// Skin that is hidden by clothes is dropped
const skinTris = groups.body.filter((t) => {
  const c = triMean(t)
  if (t.every(isArm)) return armT(c) > SLEEVE - 0.2
  return c.y > collarY - 0.05
})
const isHeadTri = (t) => triMean(t).y > collarY - 0.05 && !t.every(isArm)

// Face: keep detail where the face targets move it, so lids and lips stay clean
const mi = Object.fromEntries(FACE_TARGETS.map((n, i) => [n, i]))
const face0 = extract(skinTris.filter(isHeadTri))
const eyeC = { Left: mean(inGroup('joint-l-eye')), Right: mean(inGroup('joint-r-eye')) }
const arms = simplify(extract(skinTris.filter((t) => !isHeadTri(t))), 1000)
paint(arms, COLORS.skin)

const tights = groups['helper-tights']
let cloth = extract(
  tights.filter((t) => {
    const c = triMean(t)
    return c.y > hemY - 0.1 && c.y < collarY + 0.06
  }),
  (p, i) =>
    isArm(i) ? 0.012 + 0.014 * Math.max(0, armT(p)) : 0.012 + 0.018 * THREE.MathUtils.smoothstep(waistY + 0.12 - p.y, 0, 0.14),
)
cloth = clip(cloth, (p) => (Math.abs(p.x) > Math.abs(J('LeftArm').x) ? SLEEVE - armT(p) : 1))
cloth = clip(cloth, (p) => (p.y > hemY + 0.25 ? 1 : p.y - hemY))
// Round neckline: lower at the throat than at the nape
cloth = clip(cloth, (p) => collarY + 0.016 - 0.2 * Math.max(0, p.z - J('Neck').z) - p.y)
const shirt = paint(simplify(cloth, 460), COLORS.shirt)

let legs = extract(
  tights.filter((t) => {
    const c = triMean(t)
    return !t.some(isArm) && c.y < waistY + 0.05 && c.y > ankleY - 0.06
  }),
  (p) => 0.004 + 0.02 * THREE.MathUtils.smoothstep(hipY - p.y, 0.02, 0.8),
)
legs = clip(
  clip(legs, (p) => waistY - p.y),
  (p) => p.y - ankleY,
)
const pants = paint(simplify(legs, 460), COLORS.pants)

// Shoes are the convex hull of each foot, slightly inflated
const shoes = ['Left', 'Right'].map((side) => {
  const s = side === 'Left' ? 1 : -1
  const idx = inGroup('body').filter((i) => V[i].x * s > 0 && V[i].y < ankleY + 0.05 && !isArm(i))
  const c = mean(idx)
  const pts = idx.map((i) => {
    const p = V[i].clone().sub(c)
    p.x *= 1.12
    p.z *= 1.07
    p.add(c)
    p.y = p.y < 0.03 ? 0 : p.y + 0.008
    p.i = i
    return p
  })
  const part = newPart(),
    map = new Map()
  for (const f of new ConvexHull().setFromPoints(pts).faces) {
    const t = []
    let e = f.edge
    do {
      t.push(e.head().point)
      e = e.next
    } while (e !== f.edge)
    part.tris.push(
      t.map((p) => {
        if (!map.has(p.i)) {
          map.set(p.i, part.pos.length)
          part.pos.push(p)
          part.w.push(W[p.i])
          part.mo.push(null)
        }
        return map.get(p.i)
      }),
    )
  }
  return paint(simplify(part, 90), COLORS.shoe)
})

// ---- face paint: lips, mouth lining, beard
const eyeY = eyeC.Left.y
const eyeZ = eyeC.Left.z
const k = HEAD_SCALE
const lipLine = (() => {
  // The seam between the lips is where jawOpen jumps from ~0 to a large drop
  const pts = []
  face0.pos.forEach((p, i) => {
    const d = face0.mo[i][mi.mouthLowerDownLeft] ?? face0.mo[i][mi.mouthLowerDownRight]
    if (d && Math.abs(p.x) < 0.03 * k && d.y < -0.004) pts.push(p)
  })
  const top = pts.sort((a, b) => b.z - a.z).slice(0, 12)
  return { y: Math.max(...top.map((p) => p.y)), z: top[0].z }
})()
const noseBaseY = eyeY - (eyeY - lipLine.y) * 0.66

// The ears are whatever MakeHuman's ear target moves
const earVerts = new Set(
  ['l', 'r'].flatMap((s) =>
    parseTarget(gunzipSync(readFileSync(path.join(data, `targets/ears/${s}-ear-scale-incr.target.gz`))).toString())
      .filter(([, x, y, z]) => Math.hypot(x, y, z) > 0.003)
      .map(([i]) => V[i]),
  ),
)
const earList = [...earVerts]
const headList = [...new Set(skinTris.filter(isHeadTri).flat())].map((i) => V[i])
const onEar = (p, pad = 0) => {
  if (Math.abs(p.x) < 0.05) return false
  if (pad) return earList.some((q) => q.distanceTo(p) < pad)
  return earVerts.has(headList.reduce((a, q) => (q.distanceToSquared(p) < a.distanceToSquared(p) ? q : a)))
}

function onScalp(p) {
  if (onEar(p)) return false
  const ax = Math.abs(p.x)
  if (p.z > eyeZ - 0.035 * k) return p.y > eyeY + 0.062 * k // forehead
  if (p.z > eyeZ - 0.085 * k) return p.y > eyeY + (ax > 0.045 * k ? 0.012 : 0.062) * k // temples
  return p.y > eyeY - 0.035 * k // sides and back
}

function regionOf(c) {
  if (onEar(c)) return 'skin'
  const ax = Math.abs(c.x)
  const dy = c.y - lipLine.y
  const lipW = 0.027 * k
  const frontZ = lipLine.z - (0.55 * ax * ax) / 0.03 // the lips curve back towards the corners
  if (ax < lipW * 1.25 && Math.abs(dy) < 0.03 * k && c.z < frontZ - 0.011 * k && c.z > lipLine.z - 0.09 * k) return 'mouth'
  if (c.z > lipLine.z - 0.05 * k && ax < lipW && Math.abs(dy) < 0.0095 * k * (1.1 - (ax / lipW) * 0.6)) return 'lip'
  const jaw = c.y < noseBaseY - 0.001 && c.y > neckY + 0.035
  const underJaw = c.y < lipLine.y - 0.055 * k && c.z < eyeZ - 0.06 * k
  const cheekLine = noseBaseY - 0.002 + Math.max(0, ax - 0.022 * k) * 0.6
  if (jaw || (c.y < cheekLine && c.y > neckY + 0.03 && ax > 0.02 * k)) {
    if (c.z > eyeZ - 0.095 * k && !underJaw && c.y < cheekLine) return 'beard'
  }
  if (onScalp(c)) return 'hair'
  // Sideburns join the beard to the hair
  if (ax > 0.05 * k && c.z < eyeZ - 0.066 * k && c.z > eyeZ - 0.1 * k && c.y > lipLine.y && c.y < eyeY + 0.03 * k) return 'beard'
  return 'skin'
}
// Triangles are spent where the face targets move the skin (lids, lips, brows) and along colour edges
const feat = [
  ['jawOpen'],
  ['eyeBlinkLeft', 'eyeBlinkRight'],
  ['mouthSmileLeft', 'mouthSmileRight'],
  ['browInnerUp'],
  ['mouthUpperUpLeft', 'mouthUpperUpRight'],
  ['mouthLowerDownLeft', 'mouthLowerDownRight'],
]
const gain = [7, 16, 7, 7, 7, 7]
const face = simplify(face0, 1250, (p, i) => {
  const reg = regionOf(p)
  return [
    ...feat.flatMap((names, fi) => {
      const s = new THREE.Vector3()
      for (const n of names) if (face0.mo[i][mi[n]]) s.add(face0.mo[i][mi[n]])
      return s.multiplyScalar(gain[fi]).toArray()
    }),
    reg === 'beard' ? 0.05 : 0,
    reg === 'lip' ? 0.08 : 0,
    reg === 'hair' ? 0.03 : 0,
  ]
})
paint(face, (c) => COLORS[regionOf(c)])

// Push the beard out so it reads as a chunky shape
{
  const n = face.pos.map(() => new THREE.Vector3())
  const only = face.pos.map(() => true)
  face.tris.forEach((t, i) => {
    const fn = new THREE.Vector3()
      .subVectors(face.pos[t[1]], face.pos[t[0]])
      .cross(new THREE.Vector3().subVectors(face.pos[t[2]], face.pos[t[0]]))
    t.forEach((v) => {
      n[v].add(fn)
      if (face.colors[i] !== COLORS.beard) only[v] = false
    })
  })
  face.pos.forEach((p, i) => {
    if (only[i]) p.addScaledVector(n[i].normalize(), 0.009)
  })
}

// ---- eyes
function eye(side) {
  const helper = inGroup(side === 'Left' ? 'helper-l-eye' : 'helper-r-eye')
  const c = mean(helper)
  const r = Math.max(...helper.map((i) => V[i].distanceTo(c))) * 0.985
  const p = newPart()
  const rings = [0, 24, 46, 75, 110],
    seg = 10
  const at = (deg, j, yaw = 0, pitch = 0) => {
    const a = THREE.MathUtils.degToRad(deg),
      b = (j / seg) * Math.PI * 2
    return new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a))
      .applyEuler(new THREE.Euler(pitch, yaw, 0))
      .multiplyScalar(r)
  }
  const s = side === 'Left' ? 1 : -1 // +x is the patient's left
  const look = {
    [`eyeLookUp${side}`]: [0, -0.42],
    [`eyeLookDown${side}`]: [0, 0.42],
    [`eyeLookOut${side}`]: [0.55 * s, 0],
    [`eyeLookIn${side}`]: [-0.55 * s, 0],
  }
  const add = (deg, j) => {
    const p0 = at(deg, j)
    p.pos.push(p0.clone().add(c))
    p.w.push({ Head: 1 })
    p.mo.push(FACE_TARGETS.map((n) => (look[n] ? at(deg, j, ...look[n]).sub(p0) : null)))
    return p.pos.length - 1
  }
  const quad = (r0, r1, color) => {
    for (let j = 0; j < seg; j++) {
      const a = add(r0, j),
        b = add(r1, j),
        d = add(r1, j + 1),
        e = add(r0, j + 1)
      if (r0 > 0) {
        p.tris.push([a, b, d], [a, d, e])
        p.colors.push(color, color)
      } else {
        p.tris.push([a, b, d])
        p.colors.push(color)
      }
    }
  }
  quad(rings[0], rings[1], COLORS.iris)
  for (let i = 1; i < rings.length - 1; i++) quad(rings[i], rings[i + 1], COLORS.sclera)
  return p
}

// ---- eyebrows: chunky bars that ride on the forehead and copy its movement
function brow(side) {
  const s = side === 'Left' ? 1 : -1
  const p = newPart()
  const near = (x, y) => {
    let best = -1,
      bd = 1e9
    face0.pos.forEach((q, i) => {
      if (q.z < eyeZ) return
      const d = Math.hypot(q.x - x, q.y - y)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }
  const cx = Math.abs(eyeC.Left.x)
  const cols = [
    [-0.021, 0.0205, 0.0062],
    [-0.008, 0.0235, 0.0068],
    [0.008, 0.0245, 0.006],
    [0.0235, 0.0185, 0.0036],
  ]
  const rows = cols.map(([dx, dy, h]) => {
    const x = s * (cx + dx * k),
      y = eyeY + dy * k
    const i = near(x, y)
    const z = face0.pos[i].z
    const add = (yy, zz) => {
      p.pos.push(new THREE.Vector3(x, yy, zz))
      p.w.push({ Head: 1 })
      p.mo.push(face0.mo[i].map((d) => (d ? d.clone().multiplyScalar(1.5) : null)))
      return p.pos.length - 1
    }
    return [
      add(y - h * k, z - 0.006),
      add(y - h * k * 0.8, z + 0.0085),
      add(y + h * k * 0.8, z + 0.0065),
      add(y + h * k, z - 0.008),
    ]
  })
  const tri = (...t) => {
    p.tris.push(s > 0 ? t : [t[0], t[2], t[1]])
    p.colors.push(COLORS.brow)
  }
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < 4; j++) {
      const a = rows[i][j],
        b = rows[i + 1][j],
        c = rows[i + 1][(j + 1) % 4],
        d = rows[i][(j + 1) % 4]
      tri(a, b, c)
      tri(a, c, d)
    }
  tri(rows[0][0], rows[0][1], rows[0][2])
  tri(rows[0][0], rows[0][2], rows[0][3])
  const e = rows.at(-1)
  tri(e[0], e[2], e[1])
  tri(e[0], e[3], e[2])
  return p
}

// ---- hair: overlapping faceted clumps on the scalp
function hair() {
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const top = Math.max(...face0.pos.map((p) => p.y))
  const mid = new THREE.Vector3(0, eyeY + 0.03 * k, eyeZ - 0.085 * k)
  const cand = face0.pos.filter((p) => onScalp(p) && !onEar(p, 0.012))
  const picked = []
  const step = 0.026 * k
  for (let i = cand.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[cand[i], cand[j]] = [cand[j], cand[i]]
  }
  for (const p of cand) if (picked.every((q) => q.distanceTo(p) > step)) picked.push(p)
  return picked.map((p) => {
    const n = p.clone().sub(mid).normalize()
    const up = (p.y - eyeY) / (top - eyeY)
    const r = (0.0185 + 0.009 * Math.max(0, up) + rnd() * 0.004) * k
    const m = new THREE.Matrix4().compose(
      p.clone().addScaledVector(n, r * 0.35),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
      new THREE.Vector3(r, r * (0.85 + rnd() * 0.3), r),
    )
    const col = new THREE.Color(COLORS.hair).multiplyScalar(HAIR_SHADES[0] + rnd() * (HAIR_SHADES[1] - HAIR_SHADES[0]))
    return rigid(new THREE.IcosahedronGeometry(1, 0), 'Head', m, `#${col.getHexString()}`)
  })
}

const teeth = [
  paint(extract(groups['helper-upper-teeth']), COLORS.teeth),
  paint(extract(groups['helper-lower-teeth']), COLORS.teeth),
]
const tongue = paint(simplify(extract(groups['helper-tongue']), 60), COLORS.tongue)

// ---------------------------------------------------------------- write GLB

const doc = new Document()
doc.createBuffer()
doc.getRoot().getAsset().generator = 'reflex build-patient'
doc.getRoot().getAsset().copyright = 'Generated from MakeHuman (CC0) and TalkingHead (MIT) assets'
const scene = doc.createScene('Scene')
const armature = doc.createNode('Armature')
scene.addChild(armature)
const nodes = {}
const skin = doc.createSkin('Armature')
const ibm = []
for (const n of boneNames) {
  const { parent, world } = bones[n]
  const local = parent ? bones[parent].world.clone().invert().multiply(world) : world
  nodes[n] = doc.createNode(n).setMatrix(local.toArray())
  // TalkingHead animates translation / rotation / scale, so store them separately
  const t = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3()
  local.decompose(t, q, s)
  nodes[n].setTranslation(t.toArray()).setRotation(q.toArray()).setScale([1, 1, 1])
  ;(parent ? nodes[parent] : armature).addChild(nodes[n])
  skin.addJoint(nodes[n])
  ibm.push(...world.clone().invert().toArray())
}
const buffer = doc.getRoot().listBuffers()[0]
const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
skin.setInverseBindMatrices(acc('MAT4', new Float32Array(ibm))).setSkeleton(nodes.Hips)

// No normals are stored: glTF then requires flat shading, which is the look we want
const material = doc.createMaterial('Patient').setRoughnessFactor(0.95).setMetallicFactor(0).setDoubleSided(true)

function writeMesh(name, parts, withMorphs) {
  const pos = [],
    col = [],
    jnt = [],
    wgt = [],
    idx = [],
    mo = morphs.map(() => [])
  for (const p of parts) {
    const seen = new Map()
    p.tris.forEach((t, ti) => {
      for (const v of t) {
        const key = `${v}|${p.colors[ti]}`
        if (!seen.has(key)) {
          seen.set(key, pos.length / 3)
          pos.push(...p.pos[v].toArray())
          col.push(...new THREE.Color(p.colors[ti]).toArray(), 1)
          let e = Object.entries(p.w[v])
            .filter(([b]) => nodes[b])
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
          if (!e.length) throw new Error(`vertex without weights in ${name}`)
          const s = e.reduce((x, y) => x + y[1], 0)
          while (e.length < 4) e.push([boneNames[0], 0])
          jnt.push(...e.map(([b]) => boneNames.indexOf(b)))
          wgt.push(...e.map(([, w]) => w / s))
          if (withMorphs)
            mo.forEach((m, i) => {
              const d = p.mo[v]?.[i]
              m.push(d ? d.x : 0, d ? d.y : 0, d ? d.z : 0)
            })
        }
        idx.push(seen.get(key))
      }
    })
  }
  const prim = doc
    .createPrimitive()
    .setMaterial(material)
    .setIndices(acc('SCALAR', new Uint16Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos)))
    .setAttribute(
      'COLOR_0',
      acc(
        'VEC4',
        Uint8Array.from(col, (c) => Math.round(c * 255)),
      ).setNormalized(true),
    )
    .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(jnt)))
    .setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(wgt)))
  const mesh = doc.createMesh(name).addPrimitive(prim)
  if (withMorphs) {
    mo.forEach((m, i) =>
      prim.addTarget(
        doc.createPrimitiveTarget(FACE_TARGETS[i]).setAttribute('POSITION', acc('VEC3', new Float32Array(m)).setSparse(true)),
      ),
    )
    mesh.setExtras({ targetNames: FACE_TARGETS }).setWeights(morphs.map(() => 0))
  }
  armature.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin))
  console.log(name, 'vertices', pos.length / 3, 'triangles', idx.length / 3)
}
writeMesh('PatientHead', [face, eye('Left'), eye('Right'), brow('Left'), brow('Right'), ...teeth, tongue], true)
writeMesh('PatientBody', [arms, shirt, pants, ...shoes, ...hair()], false)

const glb = await new NodeIO().writeBinary(doc)
writeFileSync(outFile, glb)
console.log(outFile, `${(glb.byteLength / 1024).toFixed(0)} KB`, 'bones', boneNames.length)
