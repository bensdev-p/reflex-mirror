import * as THREE from 'three'
import type { ExamRequest, Mood, Movement, Station } from '../lib/stations'
import { Patient } from './patient'
import { buildRoom } from './room'

/** What happened during a movement. What he says about it follows from this, so it always matches the case. */
export const REACTIONS = ['started', 'hurts', 'eased', 'stuck', 'reached'] as const
export type Reaction = (typeof REACTIONS)[number]

/** 30 frames a second keeps small computers such as a Raspberry Pi cool. */
const FRAME_MS = 1000 / 30
/** Slower than this for a while, and the picture gets simpler. */
const TOO_SLOW_MS = 48
const STANDING_UP_MS = 1500

const shot = (pos: [number, number, number], look: [number, number, number]) => ({
  pos: new THREE.Vector3(...pos),
  look: new THREE.Vector3(...look),
})
const SHOTS = {
  sit: shot([0, 1.22, 1.95], [0, 0.98, -0.3]),
  stand: shot([0, 1.45, 3.95], [0, 1.32, 0]),
}
const EXAM_SHOTS: Partial<Record<Movement, typeof SHOTS.sit>> = {
  shoulder_abduction: shot([0, 1.45, 4.7], [0, 1.34, 0]),
  // Backward movement cannot be seen from the front
  shoulder_extension: shot([-1.95, 1.5, 3.3], [0, 1.3, 0]),
}
const STOOL_ASIDE = new THREE.Vector3(-0.15, 0, -1.15)

/** The room with one patient in it. Everything here draws or moves. What he says is decided in `lib/visit.ts`. */
export class ExamRoom {
  readonly patient: Patient
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly look = SHOTS.sit.look.clone()
  private readonly room = buildRoom()
  private readonly key = new THREE.DirectionalLight('#fff0dc', 2.2)
  private request = 0
  private closed = false

  private constructor(host: HTMLElement) {
    // Throws when the computer has no working 3D graphics
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(host.clientWidth, host.clientHeight)
    this.renderer.shadowMap.enabled = true
    host.append(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(27, host.clientWidth / host.clientHeight, 0.1, 30)
    this.camera.position.copy(SHOTS.sit.pos)
    this.scene.background = new THREE.Color('#b9aa98')
    const { key } = this
    key.position.set(-1.7, 2.7, 4.2)
    key.target.position.set(0, 1, 0)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.6, near: 0.5, far: 9 })
    key.shadow.normalBias = 0.03
    key.shadow.radius = 4
    const fill = new THREE.DirectionalLight('#dfe6ff', 0.7)
    fill.position.set(3, 1.5, 2)
    this.scene.add(new THREE.HemisphereLight('#fff8ee', '#a89a92', 2.3), key, key.target, fill, this.room.group)
    this.patient = new Patient(host, this.scene, this.camera)
  }

  /** Resolves once the patient is sitting there. Close it when the screen goes away, also while it still loads. */
  static async open(host: HTMLElement, station: Station, signal: AbortSignal) {
    const room = new ExamRoom(host)
    signal.addEventListener('abort', () => room.close())
    try {
      await room.patient.load(station)
    } catch (error) {
      room.close()
      throw error
    }
    if (signal.aborted) return null
    room.start()
    return room
  }

  private start() {
    let last = performance.now()
    let slow = 0
    this.renderer.setAnimationLoop((now) => {
      const gap = now - last
      if (gap < FRAME_MS - 2) return
      last = now
      this.step(Math.min(gap, 100))
      // A pause of over a second is a hidden window, not a slow computer
      slow = gap > TOO_SLOW_MS && gap < 1000 ? slow + 1 : Math.max(0, slow - 1)
      if (slow > 60 && this.key.castShadow) this.simplify()
    })
  }

  /** Drops the shadows and some sharpness, which a Raspberry Pi may need. */
  private simplify() {
    this.key.castShadow = false
    this.renderer.setPixelRatio(0.75)
  }

  /** Moves everything on by some milliseconds and draws it. */
  step(dt: number) {
    const { patient, camera, room } = this
    patient.head.animate(dt)
    const near = (ms: number) => 1 - Math.exp(-dt / ms)
    const { standing, exam } = patient
    const { pos, look } = !standing ? SHOTS.sit : (exam.busy && EXAM_SHOTS[exam.action]) || SHOTS.stand
    camera.position.lerp(pos, near(420))
    camera.lookAt(this.look.lerp(look, near(420)))
    // The stool stays under him while he sits, then rolls back
    if (standing) room.seat.position.lerp(STOOL_ASIDE, near(500))
    else {
      const hips = patient.head.objectHips.getWorldPosition(new THREE.Vector3())
      room.seat.position.lerp(hips.setY(0), near(120))
    }
    this.renderer.render(this.scene, camera)
  }

  onReaction(handler: (reaction: Reaction) => void) {
    for (const name of REACTIONS) this.patient.exam.addEventListener(name, () => handler(name))
  }

  say(id: string) {
    return this.patient.say(id)
  }

  setMood(mood: Mood) {
    this.patient.setMood(mood)
  }

  get examining() {
    return this.patient.exam.busy
  }

  /** Stands him up first if needed. A newer request, or sitting down, replaces one that is still waiting. */
  async examine(request: ExamRequest) {
    const mine = ++this.request
    if (!this.patient.standing) {
      this.stand()
      await new Promise((resolve) => window.setTimeout(resolve, STANDING_UP_MS))
    }
    if (mine === this.request && !this.closed) this.patient.exam.command(request)
  }

  lowerArms() {
    this.request++
    this.patient.exam.stop()
  }

  stand() {
    this.patient.setPose('patient-stand')
  }

  sit() {
    this.lowerArms()
    this.patient.setPose('patient-sit')
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.renderer.setAnimationLoop(null)
    void this.patient.dispose()
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      object.material.map?.dispose()
      object.material.dispose()
    })
    this.key.shadow.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
