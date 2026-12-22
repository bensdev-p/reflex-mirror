import * as THREE from 'three'
import type { ExamRequest, Finding, Movement, Pain, Side, Station } from '../lib/stations'
import { aim, type Rest } from './poses'

const { degToRad: rad, radToDeg, clamp, smoothstep, damp } = THREE.MathUtils
const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1),
  DOWN = new THREE.Vector3(0, -1, 0)
/**
 * World rotation of a bone from the rotations above it. three's getWorldQuaternion() decomposes the
 * world matrix, and TalkingHead's breathing stretches the chest unevenly, which skews that by up to 2 degrees.
 */
function spin(bone: THREE.Object3D) {
  const q = bone.quaternion.clone()
  for (let p = bone.parent; p; p = p.parent) q.premultiply(p.quaternion)
  return q
}
const turn = (axis: THREE.Vector3, d: number) => new THREE.Quaternion().setFromAxisAngle(axis, rad(d))

/** Turning inward starts with the elbow slightly out and forward, or the forearm would pass through him. */
const clearOfBelly = (s: number) => turn(Z, s * 12).multiply(turn(X, -14))

/**
 * How each movement is shown. `upper` turns the upper arm away from hanging, `elbow` is the bend, and
 * `palm` rolls the hand. `s` is +1 for the left arm and -1 for the right. Everything is in degrees.
 */
const MOVEMENTS: Record<
  Movement,
  {
    upper: (a: number, s: number) => THREE.Quaternion
    elbow?: (a: number) => number
    palm?: (a: number) => number
    lifts?: boolean
  }
> = {
  shoulder_flexion: { upper: (a) => turn(X, -a), palm: (a) => 35 * smoothstep(a, 20, 150), lifts: true },
  shoulder_abduction: {
    upper: (a, s) => turn(Z, s * a),
    palm: (a) => 80 * smoothstep(a, 50, 130),
    lifts: true,
  },
  shoulder_extension: { upper: (a) => turn(X, a) },
  // The arm has to come forward a little to clear the belly
  shoulder_adduction: {
    upper: (a, s) => turn(Z, -s * a).multiply(turn(X, -40 * smoothstep(a, 0, 18))),
  },
  external_rotation: { upper: (a, s) => turn(Y, s * a), elbow: () => 90 },
  internal_rotation: { upper: (a, s) => clearOfBelly(s).multiply(turn(Y, -s * a)), elbow: () => 90 },
  elbow_flexion: { upper: () => turn(X, 0), elbow: (a) => a, palm: () => 75 },
  elbow_extension: { upper: () => turn(X, -40), elbow: (a) => 90 - a, palm: () => 75 },
}

/** Pain from 0 to 1 at an angle. It climbs from `from`, stays through the middle, and eases to `after` past `to`. */
function painAt(pain: Pain | undefined, angle: number) {
  if (!pain) return 0
  const { from, to, after = 1 } = pain
  const third = (to - from) / 3
  return smoothstep(angle, from, from + third) * (1 - (1 - after) * smoothstep(angle, to - third / 2, to + third / 2))
}

type ArmSide = 'Left' | 'Right'
type ArmFinding = Finding & { range: number }
interface Arm {
  side: ArmSide
  sign: number
  angle: number
  velocity: number
  goal: number
  weight: number
  active: boolean
  pain: number
  /** What he has already reacted to during this movement. */
  told: boolean
  eased: boolean
  stuck: boolean
  bones: THREE.Object3D[]
  hang: THREE.Quaternion[]
}

/**
 * Drives the arms on top of TalkingHead.
 *
 * TalkingHead rewrites every bone each frame (pose, breathing, head sway, talking hands) and then
 * calls its `update` hook, just before rendering. This class runs in that hook and blends the arm
 * bones towards the exam position by `weight`, so nothing accumulates and nothing fights: at
 * weight 0 the library's own animation is untouched, at weight 1 the exam owns the arm.
 *
 * Lift angles are humerothoracic: 0 = arm at the side, 90 = horizontal, measured against the ribcage.
 * How far each movement goes and where it hurts comes from the case file, never from here.
 */
export class ShoulderExam extends EventTarget {
  speed = 62 // degrees per second for a comfortable movement
  holdMs = 2600
  action: Movement = 'shoulder_flexion'
  phase: 'rest' | 'raise' | 'hold' | 'lower' = 'rest'
  pain = 0
  arms: Record<ArmSide, Arm>
  findings!: Record<ArmSide, Record<Movement, ArmFinding>>
  private clock = 0
  private next: ExamRequest | null = null
  private torso: { bone: THREE.Object3D; restInv: THREE.Quaternion }
  private bone: (name: string) => THREE.Object3D

  constructor(armature: THREE.Object3D, rest: Rest) {
    super()
    this.bone = (n) => armature.getObjectByName(n)!
    this.torso = { bone: this.bone('Spine2'), restInv: rest.Spine2.world.clone().invert() }
    const arm = (side: ArmSide): Arm => ({
      side,
      sign: side === 'Left' ? 1 : -1,
      angle: 0,
      velocity: 0,
      goal: 0,
      weight: 0,
      active: false,
      pain: 0,
      told: false,
      eased: false,
      stuck: false,
      bones: ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => this.bone(side + n)),
      hang: ['Arm', 'ForeArm', 'Hand'].map((n) => aim(rest, side + n, [0, -1, 0])),
    })
    this.arms = { Left: arm('Left'), Right: arm('Right') }
  }

  /** Take over a case's findings. A finding replaces the normal range for that arm. */
  setCase({ movements, findings }: Station) {
    this.next = null
    this.phase = 'rest'
    this.action = 'shoulder_flexion'
    this.pain = 0
    for (const a of Object.values(this.arms))
      Object.assign(a, { angle: 0, velocity: 0, goal: 0, weight: 0, active: false, pain: 0 })
    const forArm = (side: Side) =>
      Object.fromEntries(
        Object.entries(movements).map(([name, { range }]) => [
          name,
          { range, ...structuredClone(findings[side][name as Movement]) },
        ]),
      ) as Record<Movement, ArmFinding>
    this.findings = { Left: forArm('left'), Right: forArm('right') }
  }

  finding(side: ArmSide) {
    return this.findings[side][this.action]
  }

  /**
   * Carry out a structured request (roadmap 8.4). The case decides the movement: asking for 180 degrees still
   * stops at this patient's range. requestedRange is 'maximum', 'until_pain' or a number of degrees.
   * Changing movement while an arm is up lowers it first.
   */
  command(request: ExamRequest) {
    const { action, side, requestedRange } = request
    if (this.phase !== 'rest' && action !== this.action) {
      this.next = request
      this.lower()
      return
    }
    this.next = null
    this.action = action
    this.phase = 'raise'
    this.clock = 0
    this.dispatchEvent(new CustomEvent('started'))
    for (const a of Object.values(this.arms)) {
      const { range, pain } = this.finding(a.side)
      a.active = side === 'bilateral' || side === a.side.toLowerCase()
      a.told = a.eased = a.stuck = false
      const asked =
        requestedRange === 'maximum'
          ? range
          : requestedRange === 'until_pain'
            ? pain
              ? pain.from + 0.2 * (pain.to - pain.from)
              : range
            : requestedRange
      a.goal = a.active ? clamp(asked, 0, range) : 0
    }
  }

  lower() {
    if (this.phase === 'rest') return
    this.phase = 'lower'
    for (const a of Object.values(this.arms)) a.goal = 0
  }

  /** Stop where he is, and go back down from there. */
  stop() {
    this.next = null
    this.lower()
  }

  /** Rotation is done with the elbow held at 90 degrees. */
  get elbowBent() {
    return !!MOVEMENTS[this.action].elbow
  }
  get busy() {
    return this.phase !== 'rest'
  }

  update(dtMs: number) {
    const dt = Math.min(dtMs, 100) / 1000
    this.clock += dt * 1000
    let settled = true
    let pain = 0

    for (const a of Object.values(this.arms)) {
      const f = this.finding(a.side)
      a.goal = Math.min(a.goal, f.range) // limits can be changed mid-movement
      a.pain = painAt(f.pain, a.angle)
      if (this.phase === 'raise' && a.active) {
        if (!a.told && a.pain > 0.45) {
          a.told = true
          this.dispatchEvent(new CustomEvent('hurts', { detail: { side: a.side } }))
        }
        if (a.told && !a.eased && f.pain && a.angle > f.pain.to && a.pain < 0.3) {
          a.eased = true
          this.dispatchEvent(new CustomEvent('eased', { detail: { side: a.side } }))
        }
      }

      // Speed profile: ease in, ease out, and slow right down once it hurts
      const gap = a.goal - a.angle
      const top = this.speed * (gap > 0 ? 1 - 0.72 * a.pain : 0.85)
      const want = clamp(gap * 3.2, -top, top)
      a.velocity = damp(a.velocity, want, 7, dt)
      a.angle = clamp(a.angle + a.velocity * dt, 0, f.range)
      if (a.active && Math.abs(gap) > 1.5) settled = false
      else if (this.phase === 'raise' && a.active && a.told && !a.stuck && a.pain > 0.45 && a.goal >= f.range) {
        a.stuck = true // the joint itself stops here, and it hurts
        this.dispatchEvent(new CustomEvent('stuck', { detail: { side: a.side } }))
      }

      const engaged = a.active && this.phase !== 'rest' && !(this.phase === 'lower' && a.angle < (this.elbowBent ? 4 : 14))
      a.weight = damp(a.weight, engaged ? 1 : 0, engaged ? 6 : 3.5, dt)
      if (engaged && a.weight > 0.995) a.weight = 1 // finish the blend, or a trace of the idle pose skews the angle
      if (a.weight < 0.002) {
        a.weight = 0
        if (!engaged) {
          a.angle = 0
          a.velocity = 0
        }
      }
      pain = Math.max(pain, a.pain * a.weight)
    }
    this.pain = pain

    if (this.phase === 'raise' && settled) {
      this.phase = 'hold'
      this.clock = 0
      this.dispatchEvent(new CustomEvent('reached', { detail: { pain } }))
    } else if (this.phase === 'hold' && this.clock > this.holdMs) this.lower()
    else if (this.phase === 'lower' && Object.values(this.arms).every((a) => a.weight === 0)) {
      this.phase = 'rest'
      if (this.next) this.command(this.next)
      else this.dispatchEvent(new CustomEvent('done'))
    }

    if (Object.values(this.arms).some((a) => a.weight > 0)) this.#apply()
  }

  #apply() {
    const t = performance.now() / 1000
    const q = new THREE.Quaternion()

    // Guarding: lean the trunk away from the sore side and tuck the head towards it
    for (const a of Object.values(this.arms)) {
      if (!a.pain) continue
      const p = a.pain * a.weight
      this.bone('Spine1').quaternion.multiply(turn(Z, 5 * p * a.sign))
      this.bone('Head')
        .quaternion.multiply(turn(Z, -7 * p * a.sign))
        .multiply(turn(X, 6 * p))
    }

    for (const a of Object.values(this.arms)) {
      if (!a.weight) continue
      const [clavicle, ...chain] = a.bones

      // The shoulder blade shares the lift; on the sore side the shoulder also hikes up
      const move = MOVEMENTS[this.action]
      const hike = (move.lifts ? Math.max(0, a.angle - 30) * 0.13 : 0) + (this.finding(a.side).hike ?? 9) * a.pain
      const lifted = spin(clavicle).premultiply(turn(Z, a.sign * hike))
      clavicle.quaternion.slerp(spin(clavicle.parent!).invert().multiply(lifted), a.weight)

      const torso = spin(this.torso.bone).multiply(this.torso.restInv)
      const shake = a.pain * 0.7 * Math.sin(t * 52) * Math.sin(t * 7)
      const shown = Math.max(0, a.angle + shake - 0.7 * a.pain) // the tremor never passes the limit
      const base = torso.multiply(move.upper(shown, a.sign))

      // Slight elbow bend unless the movement sets it, more when guarding
      const palm = move.palm?.(a.angle) ?? 0
      const guard = this.action === 'shoulder_flexion' ? a.pain * 70 : 0
      const bend = move.elbow?.(shown)
      const bends = bend === undefined ? [0, 7 + 16 * a.pain, 4 + 8 * a.pain] : [0, bend, bend]
      const rolls = [bend === undefined ? palm * 0.6 : 0, palm + guard * 0.5, palm + guard]
      chain.forEach((b, i) => {
        q.copy(base)
          .multiply(turn(X, -bends[i]))
          .multiply(turn(DOWN, a.sign * rolls[i]))
          .multiply(a.hang[i])
        b.quaternion.slerp(spin(b.parent!).invert().multiply(q), a.weight)
      })
    }
  }

  /**
   * Read the angle of the current movement back from where the joints really are on screen, after breathing and
   * everything else has been applied, instead of trusting the rotation that was asked for.
   */
  measure(side: ArmSide) {
    const {
      bones: [, arm, foreArm, hand],
      sign,
    } = this.arms[side]
    hand.updateWorldMatrix(true, false)
    const at = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)
    const toBody = spin(this.torso.bone).multiply(this.torso.restInv).invert()
    const upper = at(foreArm).sub(at(arm)).normalize().applyQuaternion(toBody)
    const lower = at(hand).sub(at(foreArm)).normalize().applyQuaternion(toBody)
    const between = radToDeg(upper.angleTo(lower))
    switch (this.action) {
      case 'shoulder_adduction':
        return radToDeg(Math.atan2(-sign * upper.x, -upper.y))
      case 'external_rotation':
        return radToDeg(Math.atan2(sign * lower.x, lower.z))
      case 'internal_rotation':
        lower.applyQuaternion(clearOfBelly(sign).invert())
        return radToDeg(Math.atan2(-sign * lower.x, lower.z))
      case 'elbow_flexion':
        return between
      case 'elbow_extension':
        return 90 - between
      default:
        return radToDeg(upper.angleTo(DOWN))
    }
  }
}
