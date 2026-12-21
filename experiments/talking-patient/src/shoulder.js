import * as THREE from 'three';
import { aim } from './poses.js';

const { degToRad: rad, radToDeg, clamp, smoothstep, damp } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
/**
 * World rotation of a bone from the rotations above it. three's getWorldQuaternion() decomposes the
 * world matrix, and TalkingHead's breathing stretches the chest unevenly, which skews that by up to 2 degrees.
 */
function spin(bone) {
  const q = bone.quaternion.clone();
  for (let p = bone.parent; p; p = p.parent) q.premultiply(p.quaternion);
  return q;
}
const turn = (axis, d) => new THREE.Quaternion().setFromAxisAngle(axis, rad(d));

/**
 * The physical findings for this case. The numbers are placeholders chosen to look right,
 * not clinically reviewed values.
 */
export const FINDINGS = {
  Left: { max: 170, onset: null },
  Right: { max: 95, onset: 65 },
};

/**
 * Drives the arms on top of TalkingHead.
 *
 * TalkingHead rewrites every bone each frame (pose, breathing, head sway, talking hands) and then
 * calls its `update` hook, just before rendering. This class runs in that hook and blends the arm
 * bones towards the exam position by `weight`, so nothing accumulates and nothing fights: at
 * weight 0 the library's own animation is untouched, at weight 1 the exam owns the arm.
 *
 * Angles are humerothoracic: 0 = arm at the side, 90 = horizontal, measured against the ribcage.
 */
export class ShoulderExam extends EventTarget {
  constructor(armature, rest) {
    super();
    this.findings = structuredClone(FINDINGS);
    this.speed = 62; // degrees per second for a comfortable movement
    this.holdMs = 2600;
    this.movement = 'flexion';
    this.phase = 'rest';
    this.pain = 0;
    this.clock = 0;
    this.bone = (n) => armature.getObjectByName(n);
    this.torso = { bone: this.bone('Spine2'), restInv: rest.Spine2.world.clone().invert() };
    this.arms = Object.fromEntries(['Left', 'Right'].map((side) => [side, {
      side, sign: side === 'Left' ? 1 : -1, angle: 0, velocity: 0, goal: 0, weight: 0, active: false, pain: 0, measured: 0,
      bones: ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => this.bone(side + n)),
      hang: ['Arm', 'ForeArm', 'Hand'].map((n) => aim(rest, side + n, [0, -1, 0])),
    }]));
  }

  /** The patient engine decides the range: a request for 180 degrees still stops at this patient's limit. */
  command({ movement = 'flexion', side = 'both', requested = 180 } = {}) {
    this.movement = movement;
    this.phase = 'raise';
    this.reached = false;
    this.clock = 0;
    for (const a of Object.values(this.arms)) {
      a.active = side === 'both' || side === a.side.toLowerCase();
      a.goal = a.active ? Math.min(requested, this.findings[a.side].max) : 0;
    }
  }

  lower() {
    if (this.phase === 'rest') return;
    this.phase = 'lower';
    for (const a of Object.values(this.arms)) a.goal = 0;
  }

  get busy() { return this.phase !== 'rest'; }

  update(dtMs) {
    const dt = Math.min(dtMs, 100) / 1000;
    this.clock += dt * 1000;
    let settled = true;
    let pain = 0;

    for (const a of Object.values(this.arms)) {
      const f = this.findings[a.side];
      a.goal = Math.min(a.goal, f.max); // limits can be changed mid-movement
      a.pain = f.onset === null ? 0 : smoothstep(a.angle, f.onset, Math.max(f.onset + 1, f.max));

      // Speed profile: ease in, ease out, and slow right down once it hurts
      const gap = a.goal - a.angle;
      const top = this.speed * (gap > 0 ? 1 - 0.72 * a.pain : 0.85);
      const want = clamp(gap * 3.2, -top, top);
      a.velocity = damp(a.velocity, want, 7, dt);
      a.angle = clamp(a.angle + a.velocity * dt, 0, f.max);
      if (a.active && Math.abs(gap) > 1.5) settled = false;

      const engaged = a.active && this.phase !== 'rest' && !(this.phase === 'lower' && a.angle < 14);
      a.weight = damp(a.weight, engaged ? 1 : 0, engaged ? 6 : 3.5, dt);
      if (engaged && a.weight > 0.995) a.weight = 1; // finish the blend, or a trace of the idle pose skews the angle
      if (a.weight < 0.002) { a.weight = 0; if (!engaged) { a.angle = 0; a.velocity = 0; } }
      pain = Math.max(pain, a.pain * a.weight);
    }
    this.pain = pain;

    if (this.phase === 'raise' && settled) {
      this.phase = 'hold';
      this.clock = 0;
      this.dispatchEvent(new CustomEvent('reached', { detail: { pain } }));
    } else if (this.phase === 'hold' && this.clock > this.holdMs) this.lower();
    else if (this.phase === 'lower' && Object.values(this.arms).every((a) => a.weight === 0)) {
      this.phase = 'rest';
      this.dispatchEvent(new CustomEvent('done'));
    }

    if (Object.values(this.arms).some((a) => a.weight > 0)) this.#apply();
  }

  #apply() {
    const t = performance.now() / 1000;
    const q = new THREE.Quaternion();

    // Guarding: lean the trunk away from the sore side and tuck the head towards it
    for (const a of Object.values(this.arms)) {
      if (!a.pain) continue;
      const p = a.pain * a.weight;
      this.bone('Spine1').quaternion.multiply(turn(Z, 5 * p * a.sign));
      this.bone('Head').quaternion.multiply(turn(Z, -7 * p * a.sign)).multiply(turn(X, 6 * p));
    }

    for (const a of Object.values(this.arms)) {
      if (!a.weight) continue;
      const [clavicle, ...chain] = a.bones;

      // The shoulder blade shares the lift; on the sore side the shoulder also hikes up
      const hike = Math.max(0, a.angle - 30) * 0.13 + 9 * a.pain;
      const lifted = spin(clavicle).premultiply(turn(Z, a.sign * hike));
      clavicle.quaternion.slerp(spin(clavicle.parent).invert().multiply(lifted), a.weight);

      const torso = spin(this.torso.bone).multiply(this.torso.restInv);
      const shake = a.pain * 0.7 * Math.sin(t * 52) * Math.sin(t * 7);
      const shown = Math.max(0, a.angle + shake - 0.7 * a.pain); // the tremor never passes the limit
      const lift = this.movement === 'abduction' ? turn(Z, a.sign * shown) : turn(X, -shown);
      const base = torso.multiply(lift);

      // Slight elbow bend, more when guarding. Palms turn forwards as the arm comes up.
      const roll = this.movement === 'abduction' ? 80 * smoothstep(a.angle, 50, 130) : 35 * smoothstep(a.angle, 20, 150);
      const palm = this.movement === 'abduction' ? 0 : a.pain * 70;
      const bends = [0, 7 + 16 * a.pain, 4 + 8 * a.pain];
      const rolls = [roll * 0.6, roll + palm * 0.5, roll + palm];
      chain.forEach((b, i) => {
        q.copy(base).multiply(turn(X, -bends[i])).multiply(turn(DOWN, a.sign * rolls[i])).multiply(a.hang[i]);
        b.quaternion.slerp(spin(b.parent).invert().multiply(q), a.weight);
      });
    }
  }

  /**
   * Read the arm angle back from where the shoulder and elbow really are on screen, after breathing and
   * everything else has been applied, instead of trusting the rotation that was asked for.
   */
  measure(side) {
    const [, arm, foreArm] = this.arms[side].bones;
    foreArm.updateWorldMatrix(true, false);
    const from = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld);
    const dir = new THREE.Vector3().setFromMatrixPosition(foreArm.matrixWorld).sub(from).normalize();
    const torso = spin(this.torso.bone).multiply(this.torso.restInv);
    return radToDeg(dir.applyQuaternion(torso.invert()).angleTo(DOWN));
  }
}
