import * as THREE from 'three'

type Vec = [number, number, number]
/** A bone's orientation before anything poses it. */
export interface RestBone {
  parent: string | null
  local: THREE.Quaternion
  world: THREE.Quaternion
  dir: THREE.Vector3
  pos: THREE.Vector3
}
export type Rest = Record<string, RestBone>
interface BoneSpec {
  dir?: Vec
  twist?: number
  /** Degrees from rest. */
  tilt?: Vec
  flat?: boolean
}
type Spec = Record<string, BoneSpec>

const v = (a: Vec) => new THREE.Vector3(...a).normalize()
const deg = THREE.MathUtils.degToRad

/** Rest orientation of every bone, read from the model before TalkingHead starts posing it. */
export function readRest(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const rest: Rest = {}
  root.traverse((b) => {
    if (!(b instanceof THREE.Bone)) return
    const world = b.getWorldQuaternion(new THREE.Quaternion())
    rest[b.name] = {
      parent: b.parent instanceof THREE.Bone ? b.parent.name : null,
      local: b.quaternion.clone(),
      world,
      dir: new THREE.Vector3(0, 1, 0).applyQuaternion(world), // bones point along +Y
      pos: b.getWorldPosition(new THREE.Vector3()),
    }
  })
  return rest
}

/** World orientation that points a bone along `dir`, turned about its own length by `twist` degrees. */
export function aim(rest: Rest, name: string, dir: Vec, twist = 0) {
  const d = v(dir)
  const q = new THREE.Quaternion().setFromUnitVectors(rest[name].dir, d).multiply(rest[name].world)
  return twist ? new THREE.Quaternion().setFromAxisAngle(d, deg(twist)).multiply(q) : q
}

/**
 * Turn readable world directions into a TalkingHead pose template.
 */
function makePose(rest: Rest, hips: Vec, spec: Spec, flags: object) {
  const world: Record<string, THREE.Quaternion> = {}
  const props: Record<string, object> = { 'Hips.position': { x: hips[0], y: hips[1], z: hips[2] } }
  for (const [name, r] of Object.entries(rest)) {
    const s = spec[name]
    const parent = r.parent ? world[r.parent] : new THREE.Quaternion()
    let q
    if (s?.dir) q = aim(rest, name, s.dir, s.twist)
    else if (s?.tilt) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(s.tilt.map(deg) as Vec))).multiply(r.world)
    else if (s?.flat) q = r.world.clone()
    else q = parent.clone().multiply(r.local)
    world[name] = q
    if (/Eye$/.test(name)) continue
    const l = parent.clone().invert().multiply(q)
    props[`${name}.quaternion`] = { x: l.x, y: l.y, z: l.z, w: l.w }
  }
  return { ...flags, props }
}

/** Writes the left side once and mirrors it for the right. */
const both = (spec: Spec) => {
  const out: Spec = {}
  for (const [name, s] of Object.entries(spec)) {
    out[`Left${name}`] = s
    out[`Right${name}`] = {
      ...s,
      ...(s.dir && { dir: [-s.dir[0], s.dir[1], s.dir[2]] as Vec, twist: -(s.twist ?? 0) }),
      ...(s.tilt && { tilt: [s.tilt[0], -s.tilt[1], -s.tilt[2]] as Vec }),
    }
  }
  return out
}

export const SEAT_HEIGHT = 0.5

export function buildPoses(rest: Rest) {
  const hipY = rest.Hips.pos.y
  return {
    'patient-stand': makePose(
      rest,
      [0, hipY, 0],
      {
        Head: { tilt: [2, 0, 3] },
        ...both({
          Arm: { dir: [0.16, -1, 0.0] },
          ForeArm: { dir: [0.07, -1, 0.2] },
          Hand: { dir: [0.0, -1, 0.2] },
          UpLeg: { dir: [0.075, -1, 0.01] },
          Leg: { dir: [0.03, -1, -0.045] },
          Foot: { flat: true },
        }),
      },
      { standing: true },
    ),
    'patient-sit': makePose(
      rest,
      [0, SEAT_HEIGHT + 0.1, 0],
      {
        Hips: { tilt: [4, 0, 0] },
        Spine: { tilt: [9, 0, 0] },
        Spine1: { tilt: [13, 0, 1] },
        Spine2: { tilt: [16, 0, 1] },
        Neck: { tilt: [12, 0, 3] },
        Head: { tilt: [2, 0, 6] },
        ...both({
          Arm: { dir: [0.36, -1, 0.34] },
          ForeArm: { dir: [-0.4, -0.2, 1], twist: -50 },
          Hand: { dir: [-0.5, 0.0, 1], twist: -80 },
          UpLeg: { dir: [0.36, -0.06, 1] },
          Leg: { dir: [0.02, -1, 0.0] },
          Foot: { flat: true },
        }),
      },
      { sitting: true },
    ),
  }
}
