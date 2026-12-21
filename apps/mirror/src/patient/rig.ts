import * as THREE from 'three'

export type Pose = 'sit' | 'raise'
export type Mood = 'neutral' | 'worried' | 'pain'

const SKIN = 0xd99a6c
const SHIRT = 0x33478c
const PANTS = 0x45424c
const HAIR = 0x3a2620

const material = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true })

/** Repeatable pseudo-random numbers, so the patient looks the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/** Skins a stack of ellipses: [y, x radius, z radius, z offset]. */
function loft(rings: [number, number, number, number?][], sides: number, wobble = 0.05) {
  const random = seeded(rings.length * 97 + sides)
  const points: number[] = []
  const faces: number[] = []
  for (const [y, rx, rz, z = 0] of rings) {
    for (let i = 0; i < sides; i++) {
      const angle = ((i + 0.5) / sides) * Math.PI * 2
      const r = 1 + (random() - 0.5) * wobble
      points.push(Math.sin(angle) * rx * r, y, Math.cos(angle) * rz * r + z)
    }
  }
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i
      const b = ring * sides + ((i + 1) % sides)
      // Alternating the diagonal gives the folded-paper look.
      if ((i + ring) % 2) faces.push(a, b, a + sides, b, b + sides, a + sides)
      else faces.push(a, b, b + sides, a, b + sides, a + sides)
    }
  }
  const cap = (ring: number, flip: boolean) => {
    const [y, , , z = 0] = rings[ring]
    const center = points.length / 3
    points.push(0, y, z)
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i
      const b = ring * sides + ((i + 1) % sides)
      faces.push(center, flip ? b : a, flip ? a : b)
    }
  }
  cap(0, true)
  cap(rings.length - 1, false)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material(color))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function joint(parent: THREE.Object3D, x: number, y: number, z = 0) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)

/** side is 1 for the patient's left and -1 for the patient's right. */
function buildArm(chest: THREE.Object3D, side: number) {
  const shoulder = joint(chest, side * 0.186, 0.425)
  add(shoulder, new THREE.IcosahedronGeometry(0.066, 1), SHIRT)
  add(shoulder, loft([[-0.17, 0.064, 0.068], [-0.08, 0.063, 0.067], [0.01, 0.062, 0.066]], 7), SHIRT)
  add(shoulder, loft([[-0.29, 0.04, 0.043], [-0.22, 0.05, 0.052], [-0.13, 0.055, 0.057]], 7), SKIN)
  const elbow = joint(shoulder, 0, -0.29)
  add(elbow, new THREE.IcosahedronGeometry(0.043, 1), SKIN)
  add(elbow, loft([[-0.25, 0.026, 0.03], [-0.16, 0.04, 0.043], [-0.07, 0.048, 0.05], [0, 0.041, 0.043]], 7), SKIN)
  const wrist = joint(elbow, 0, -0.25)
  add(wrist, loft([[-0.095, 0.018, 0.042], [-0.05, 0.02, 0.045], [0.01, 0.024, 0.028]], 6), SKIN)
  for (let i = 0; i < 4; i++) {
    const length = [0.07, 0.082, 0.078, 0.062][i]
    const finger = add(wrist, box(0.017, length, 0.018), SKIN, 0, -0.09 - length / 2, 0.033 - i * 0.022)
    finger.rotation.x = (1.5 - i) * -0.06
  }
  const thumb = add(wrist, box(0.018, 0.068, 0.02), SKIN, -side * 0.006, -0.058, 0.056)
  thumb.rotation.x = -0.65
  return { shoulder, elbow, wrist }
}

function buildLeg(hips: THREE.Object3D, side: number) {
  const hip = joint(hips, side * 0.095, -0.02)
  add(hip, new THREE.IcosahedronGeometry(0.098, 1), PANTS)
  add(hip, loft([[-0.43, 0.066, 0.07], [-0.2, 0.084, 0.09], [0, 0.098, 0.1]], 7), PANTS)
  const knee = joint(hip, 0, -0.43)
  add(knee, new THREE.IcosahedronGeometry(0.069, 1), PANTS)
  add(knee, loft([[-0.42, 0.05, 0.055], [-0.18, 0.064, 0.07], [0, 0.064, 0.068]], 7), PANTS)
  add(knee, box(0.09, 0.07, 0.24), 0xd8d4cc, 0, -0.45, 0.05)
  return { hip, knee }
}

function buildHead(neck: THREE.Object3D) {
  const head = joint(neck, 0, 0.17, 0.012)
  add(head, loft([[-0.118, 0.04, 0.04, 0.03], [-0.085, 0.062, 0.07, 0.018], [-0.03, 0.079, 0.09, 0.006], [0.03, 0.086, 0.097], [0.08, 0.083, 0.097, -0.004], [0.12, 0.062, 0.076, -0.006], [0.145, 0.03, 0.036, -0.006]], 10, 0.03), SKIN)
  add(head, loft([[-0.132, 0.034, 0.034, 0.036], [-0.1, 0.064, 0.074, 0.022], [-0.055, 0.081, 0.091, 0.01], [-0.036, 0.08, 0.086, 0.004]], 10, 0.05), HAIR)
  for (const side of [-1, 1]) {
    add(head, new THREE.IcosahedronGeometry(0.022, 0), SKIN, side * 0.09, 0.005, -0.004).scale.set(0.6, 1.2, 0.9)
    add(head, box(0.014, 0.07, 0.036), HAIR, side * 0.081, 0.005, 0.03)
  }
  const nose = add(head, new THREE.ConeGeometry(0.018, 0.058, 4), SKIN, 0, -0.001, 0.1)
  nose.rotation.set(-0.2, Math.PI / 4, 0)

  const random = seeded(41)
  for (let i = 0; i < 90; i++) {
    const y = 1 - (i / 89) * 1.35
    const angle = i * 2.39996
    const ring = Math.sqrt(Math.max(0, 1 - y * y))
    const x = Math.sin(angle) * ring
    const z = Math.cos(angle) * ring
    // Leave the face and ears clear.
    if (z > 0.25 && y < 0.62) continue
    if (z > -0.15 && y < 0.3) continue
    const curl = add(head, new THREE.IcosahedronGeometry(0.03 + random() * 0.012, 0), random() > 0.5 ? HAIR : 0x4a3229, x * 0.09, 0.03 + y * 0.122, z * 0.1 - 0.008)
    curl.rotation.set(random() * 3, random() * 3, random() * 3)
  }

  const eyes = [-1, 1].map((side) => {
    const eye = joint(head, side * 0.034, 0.024, 0.088)
    add(eye, new THREE.SphereGeometry(0.0135, 8, 6), 0xf4efe8).scale.set(1.1, 0.68, 0.6)
    add(eye, new THREE.SphereGeometry(0.0075, 8, 6), 0x2a1a12, 0, 0, 0.0065).scale.set(1, 1, 0.5)
    add(head, box(0.036, 0.012, 0.014), SKIN, side * 0.034, 0.0365, 0.093)
    return eye
  })
  const brows = [-1, 1].map((side) => add(head, box(0.04, 0.011, 0.014), HAIR, side * 0.035, 0.054, 0.097))
  const mouth = joint(head, 0, -0.057, 0.101)
  const inner = add(mouth, box(0.036, 0.012, 0.008), 0x4a1713)
  const upperLip = add(mouth, box(0.05, 0.007, 0.012), 0xc98068, 0, 0.007)
  const lowerLip = add(mouth, box(0.044, 0.009, 0.012), 0xc98068, 0, -0.007)
  const teeth = add(mouth, box(0.034, 0.006, 0.009), 0xf4efe8, 0, 0.002, 0.001)
  return { head, eyes, brows, mouth, inner, upperLip, lowerLip, teeth }
}

export function buildPatient() {
  const root = new THREE.Group()
  const hips = joint(root, 0, 0)
  add(hips, loft([[-0.09, 0.12, 0.1], [0, 0.166, 0.118], [0.06, 0.158, 0.112]], 8), PANTS)
  const chest = joint(hips, 0, 0.05)
  add(chest, loft([[-0.02, 0.17, 0.124], [0.1, 0.158, 0.116], [0.24, 0.18, 0.125], [0.37, 0.198, 0.126], [0.45, 0.19, 0.108], [0.49, 0.12, 0.084], [0.515, 0.066, 0.062]], 10), SHIRT)
  const neck = joint(chest, 0, 0.49)
  add(neck, loft([[-0.01, 0.066, 0.06], [0.05, 0.052, 0.052], [0.11, 0.052, 0.054]], 8), SKIN)
  return {
    root,
    hips,
    chest,
    neck,
    ...buildHead(neck),
    left: buildArm(chest, 1),
    right: buildArm(chest, -1),
    leftLeg: buildLeg(hips, 1),
    rightLeg: buildLeg(hips, -1),
  }
}

export type Patient = ReturnType<typeof buildPatient>

const degrees = Math.PI / 180

/** Joint angles in degrees. The painful right shoulder stops at about 75 degrees of flexion. */
const poses = {
  sit: {
    hipHeight: 0.56, hip: -84, knee: 84, lean: 6,
    leftShoulder: [-22, 9], leftElbow: -62, rightShoulder: [-18, -11], rightElbow: -58,
    tilt: 5, forward: 0, camera: [0, 1.06, 2.15], target: [0, 1.0, 0],
  },
  raise: {
    hipHeight: 0.93, hip: 0, knee: 0, lean: 0,
    leftShoulder: [-174, 6], leftElbow: -5, rightShoulder: [-74, 0], rightElbow: -6,
    tilt: 9, forward: 0.45, camera: [0, 1.6, 4.0], target: [0, 1.4, 0.45],
  },
} as const

const moods = {
  neutral: { brow: 0.05, lift: 0, squint: 1, grimace: 0 },
  worried: { brow: 0.3, lift: 0.004, squint: 0.85, grimace: 0.35 },
  pain: { brow: 0.42, lift: -0.004, squint: 0.4, grimace: 1 },
} as const

/** Moves the patient a little closer to the requested pose, with breathing, blinking and speech. */
export function animatePatient(
  p: Patient,
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  want: { pose: Pose; mood: Mood; speaking: boolean },
  time: number,
  delta: number,
) {
  const pose = poses[want.pose]
  const mood = moods[want.mood]
  const { damp } = THREE.MathUtils
  const ease = (from: number, to: number, speed = 3.2) => damp(from, to, speed, delta)
  const turn = (object: THREE.Object3D, axis: 'x' | 'y' | 'z', angle: number, speed?: number) => {
    object.rotation[axis] = ease(object.rotation[axis], angle * degrees, speed)
  }
  const breath = Math.sin(time * 1.6)

  p.hips.position.y = ease(p.hips.position.y, pose.hipHeight)
  p.root.position.z = ease(p.root.position.z, pose.forward)
  for (const leg of [p.leftLeg, p.rightLeg]) {
    turn(leg.hip, 'x', pose.hip)
    turn(leg.knee, 'x', pose.knee)
  }
  turn(p.leftLeg.hip, 'z', want.pose === 'sit' ? 9 : 2)
  turn(p.rightLeg.hip, 'z', want.pose === 'sit' ? -9 : -2)
  turn(p.chest, 'x', pose.lean + breath * 0.5)
  p.chest.scale.z = 1 + breath * 0.012

  for (const [arm, shoulder, elbow, side] of [
    [p.left, pose.leftShoulder, pose.leftElbow, 1],
    [p.right, pose.rightShoulder, pose.rightElbow, -1],
  ] as const) {
    turn(arm.shoulder, 'x', shoulder[0] + breath * 0.8, 2.4)
    turn(arm.shoulder, 'z', shoulder[1], 2.4)
    turn(arm.elbow, 'x', elbow, 2.4)
    turn(arm.elbow, 'z', want.pose === 'sit' ? -side * 24 : 0, 2.4)
    // On the right, the palm turns up. On the left, it faces the camera.
    turn(arm.wrist, 'y', want.pose === 'raise' ? (side === 1 ? 90 : 80) : -side * 40, 2.4)
  }

  const nod = want.speaking ? Math.sin(time * 3.1) * 1.6 : 0
  turn(p.head, 'z', pose.tilt + Math.sin(time * 0.6) * 1.2)
  turn(p.head, 'x', 3 + nod - pose.lean * 0.5)
  turn(p.head, 'y', Math.sin(time * 0.43) * 4)

  const blink = time % 3.9 < 0.13 ? 0.08 : 1
  for (const eye of p.eyes) eye.scale.y = damp(eye.scale.y, mood.squint * blink, 28, delta)
  p.brows.forEach((brow, i) => {
    brow.rotation.z = ease(brow.rotation.z, (i === 0 ? 1 : -1) * mood.brow, 6)
    brow.position.y = ease(brow.position.y, 0.054 + mood.lift, 6)
  })

  const talk = want.speaking ? Math.abs(Math.sin(time * 9) * Math.sin(time * 5.3 + 1)) : 0
  const open = 0.15 + Math.max(talk, mood.grimace * 0.45)
  p.inner.scale.y = damp(p.inner.scale.y, open * 1.7, 20, delta)
  p.upperLip.position.y = damp(p.upperLip.position.y, 0.003 + open * 0.009, 20, delta)
  p.lowerLip.position.y = damp(p.lowerLip.position.y, -0.003 - open * 0.011, 20, delta)
  p.teeth.visible = open > 0.35
  p.mouth.scale.x = ease(p.mouth.scale.x, 1 + mood.grimace * 0.3, 6)

  camera.position.set(
    ease(camera.position.x, pose.camera[0], 2.6),
    ease(camera.position.y, pose.camera[1], 2.6),
    ease(camera.position.z, pose.camera[2], 2.6),
  )
  target.set(ease(target.x, pose.target[0], 2.6), ease(target.y, pose.target[1], 2.6), ease(target.z, pose.target[2], 2.6))
  camera.lookAt(target)
}

export function buildRoom() {
  const room = new THREE.Group()
  add(room, new THREE.PlaneGeometry(9, 5), 0xc9b9a6, 0, 2.5, -1.6)
  const floor = add(room, new THREE.PlaneGeometry(9, 6), 0x8d8883, 0, 0, 0.5)
  floor.rotation.x = -Math.PI / 2

  // Framed shoulder poster
  add(room, box(0.52, 0.78, 0.03), 0xa9794c, -0.92, 1.62, -1.57)
  add(room, box(0.45, 0.71, 0.03), 0xeee6da, -0.92, 1.62, -1.555)
  const bone = add(room, new THREE.CylinderGeometry(0.028, 0.022, 0.36, 6), 0x9b9da6, -0.97, 1.5, -1.53)
  bone.rotation.z = 0.12
  add(room, new THREE.IcosahedronGeometry(0.062, 1), 0x9b9da6, -0.985, 1.7, -1.52)
  const blade = add(room, new THREE.ConeGeometry(0.1, 0.26, 3), 0xb6b8c0, -0.85, 1.66, -1.52)
  blade.rotation.z = Math.PI
  const collar = add(room, box(0.24, 0.03, 0.02), 0x9b9da6, -0.88, 1.81, -1.52)
  collar.rotation.z = 0.12

  // Exam table
  add(room, box(0.62, 0.5, 1.5), 0xb98a57, -1.2, 0.25, -0.75)
  add(room, box(0.68, 0.13, 1.56), 0xb8b1cc, -1.2, 0.57, -0.75)
  const back = add(room, box(0.68, 0.7, 0.12), 0xb8b1cc, -1.2, 0.95, -1.36)
  back.rotation.x = -0.25

  // Cabinets, counter and sink supplies
  add(room, box(1.3, 0.78, 0.5), 0xb98a57, 1.35, 0.39, -1.3)
  add(room, box(1.36, 0.05, 0.56), 0xe2dcd4, 1.35, 0.81, -1.3)
  add(room, box(1.0, 0.62, 0.3), 0xc0915d, 1.3, 1.72, -1.42)
  add(room, box(0.012, 0.62, 0.01), 0x8a6238, 1.18, 1.72, -1.265)
  for (const x of [1.13, 1.23]) add(room, box(0.012, 0.12, 0.02), 0x5a5550, x, 1.55, -1.25)
  add(room, new THREE.CylinderGeometry(0.05, 0.055, 0.17, 7), 0x7c828c, 0.86, 0.92, -1.2)
  add(room, new THREE.CylinderGeometry(0.05, 0.055, 0.2, 7), 0xe6e0d8, 1.0, 0.935, -1.2)
  add(room, box(0.02, 0.06, 0.02), 0x5a5550, 1.0, 1.06, -1.2)

  // Trailing plant
  add(room, new THREE.CylinderGeometry(0.1, 0.075, 0.13, 7), 0x6b4a38, 1.02, 2.1, -1.35)
  const random = seeded(7)
  for (let i = 0; i < 42; i++) {
    const trailing = i > 24
    const leaf = add(
      room,
      new THREE.IcosahedronGeometry(0.055, 0),
      [0x4c8a3c, 0x5d9f45, 0x3c7332][i % 3],
      1.02 + (random() - 0.5) * (trailing ? 0.14 : 0.36),
      trailing ? 2.1 - (i - 24) * 0.034 : 2.17 + random() * 0.13,
      -1.2 + random() * 0.12,
    )
    leaf.scale.set(1, 0.7, 0.35)
    leaf.rotation.set(random(), random() * 3, random() * 3)
  }
  return room
}

/** The stool stays behind when the patient stands up. */
export function buildStool() {
  const stool = new THREE.Group()
  add(stool, new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), 0x8f949e, 0, 0.42, -0.02)
  add(stool, new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), 0x5b5f68, 0, 0.22, -0.02)
  add(stool, new THREE.CylinderGeometry(0.2, 0.22, 0.05, 10), 0x5b5f68, 0, 0.03, -0.02)
  return stool
}
