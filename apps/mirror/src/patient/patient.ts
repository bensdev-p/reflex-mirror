import * as THREE from 'three'
import { TalkingHead } from '@met4citizen/talkinghead'
import { LipsyncEn } from '@met4citizen/talkinghead/modules/lipsync-en.mjs'
import type { Mood, Station } from '../lib/stations'
import { dress } from './palette'
import { buildPoses, readRest, type Rest } from './poses'
import { ShoulderExam } from './shoulder'

const FILES = '/patient/'

/** Resting faces. Each one is a TalkingHead mood, so blinking and small movements carry on. */
const MOODS: Record<Mood, Record<string, number>> = {
  neutral: { eyeWideLeft: 0.15, eyeWideRight: 0.15 },
  worried: {
    browInnerUp: 0.85,
    mouthFrownLeft: 0.45,
    mouthFrownRight: 0.45,
    mouthPressLeft: 0.15,
    mouthPressRight: 0.15,
    eyeWideLeft: 0.35,
    eyeWideRight: 0.35,
  },
  sad: {
    browInnerUp: 1,
    mouthFrownLeft: 0.8,
    mouthFrownRight: 0.8,
    eyesLookDown: 0.3,
    mouthShrugLower: 0.3,
    eyeSquintLeft: 0.25,
    eyeSquintRight: 0.25,
  },
  relieved: { browInnerUp: 0.3, mouthSmileLeft: 0.45, mouthSmileRight: 0.45, cheekSquintLeft: 0.3, cheekSquintRight: 0.3 },
}

// Full-strength grimace. The mouth part eases off while he talks so the words stay readable.
const GRIMACE_EYES = {
  browDownLeft: 0.75,
  browDownRight: 0.75,
  browInnerUp: 0.55,
  eyeSquintLeft: 1,
  eyeSquintRight: 1,
  cheekSquintLeft: 0.8,
  cheekSquintRight: 0.8,
  noseSneerLeft: 0.7,
  noseSneerRight: 0.7,
}
const GRIMACE_MOUTH = {
  mouthStretchLeft: 0.75,
  mouthStretchRight: 0.75,
  mouthUpperUpLeft: 0.45,
  mouthUpperUpRight: 0.45,
  mouthLowerDownLeft: 0.5,
  mouthLowerDownRight: 0.5,
  mouthFrownLeft: 0.35,
  mouthFrownRight: 0.35,
}

// By default TalkingHead lowers the lids whenever the eyes or brows drop, which reads as sleepy on this face
const LIDS = { eyeBlinkLeft: 0.06, eyeBlinkRight: 0.06 }

type Pose = 'patient-sit' | 'patient-stand'

/** A recorded line, with the time each word is said so that the lips can follow. */
interface Line {
  text: string
  audio: string
  words: string[]
  wtimes: number[]
  wdurations: number[]
  /** Missing when the sound couldn't be loaded. He then only moves his lips. */
  sound?: AudioBuffer
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

/** The person: a TalkingHead avatar with this patient's looks, voice and shoulder. */
export class Patient {
  readonly head: TalkingHead
  exam!: ShoulderExam
  lines: Record<string, Line> = {}
  private pose: Pose = 'patient-sit'
  private grimace = 0
  private wasSpeaking = false
  /** Goes up with each line, so an older one knows it was cut off. */
  private turn = 0
  /** Our own flag, because the library's can go off early when one line follows closely on another. */
  speaking = false
  private loading: Promise<void> = Promise.resolve()

  constructor(node: HTMLElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.head = new TalkingHead(node, {
      // We own the scene, camera and render loop. TalkingHead only animates the patient.
      avatarOnly: true,
      avatarOnlyScene: scene,
      avatarOnlyCamera: camera,
      // The library loads lip-sync by computed path, which bundlers cannot follow
      lipsyncModules: [],
      lipsyncLang: 'en',
      update: (dt) => this.afterPose(dt),
    })
    this.head.lipsync.en = new LipsyncEn()
  }

  load(station: Station) {
    this.loading = this.arrive(station)
    return this.loading
  }

  private async arrive(station: Station) {
    let rest: Rest = {}
    const avatar = { url: `${FILES}patient.glb`, body: 'M', lipsyncLang: 'en', baseline: LIDS }
    await Promise.all([
      this.loadLines(`${FILES}voice/${station.id}/`),
      this.head.showAvatar(avatar, null, (gltf) => {
        rest = readRest(gltf.scene)
        this.installPosesAndMoods(rest)
        gltf.scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })
          o.castShadow = true
          o.receiveShadow = true
        })
      }),
    ])
    const exam = new ShoulderExam(this.head.armature, rest)
    exam.setCase(station)
    this.exam = exam
    dress(this.head.armature, station.look)
    this.setMood('worried')
    this.head.setPoseFromTemplate(this.head.poseTemplates[this.pose], 1)
  }

  private async loadLines(folder: string) {
    this.lines = await (await fetch(`${folder}lines.json`)).json()
    await Promise.all(
      Object.values(this.lines).map(async (line) => {
        try {
          const data = await (await fetch(folder + line.audio)).arrayBuffer()
          line.sound = await this.head.audioCtx.decodeAudioData(data)
        } catch (error) {
          console.error(`The sound for "${line.text}" could not be loaded`, error)
        }
      }),
    )
  }

  private installPosesAndMoods(rest: Rest) {
    const h = this.head
    Object.assign(h.poseTemplates, buildPoses(rest))
    // Keep the library's breathing, head, eye, blink and mouth loops, but swap its random catwalk
    // poses for a slow weight shift in whichever pose the patient is in
    const keep = h.animMoods.neutral.anims.filter((a) => a.name !== 'pose')
    const shift = { name: 'pose', delay: [9000, 20000], vs: { pose: [() => this.pose] } }
    for (const [name, baseline] of Object.entries(MOODS)) {
      h.animMoods[name] = { baseline, speech: { deltaRate: 0, deltaPitch: 0, deltaVolume: 0 }, anims: [...keep, shift] }
    }
  }

  setMood(name: Mood) {
    this.head.setMood(name)
  }

  get standing() {
    return this.pose === 'patient-stand'
  }

  setPose(name: Pose) {
    if (this.pose === name) return
    this.pose = name
    this.head.poseName = name
    // The next weight shift is already queued with the pose he had when it was planned, which would sit him back down
    for (const { template, vs } of this.head.animQueue) {
      if (template.name === 'pose' && vs?.pose) vs.pose = vs.pose.map((p) => p && name)
    }
    this.head.setPoseFromTemplate(this.head.poseTemplates[name], 1500)
  }

  /** Says a recorded line with lip-sync. Resolves when he has finished or was cut off. */
  async say(id: string) {
    this.stopSpeaking()
    const mine = this.turn
    const { sound, words, wtimes, wdurations } = this.lines[id]
    // Browsers allow sound only after a click or key press. Without one, he mouths the words.
    await Promise.race([this.head.audioCtx.resume(), wait(250)])
    if (mine !== this.turn) return
    this.speaking = true
    let length = (wtimes.at(-1) ?? 0) + (wdurations.at(-1) ?? 0) + 300
    if (sound && this.head.audioCtx.state === 'running') {
      this.head.speakAudio({ audio: sound, words, wtimes, wdurations })
      length = sound.duration * 1000 + 150 // the library starts a moment late, so the lips can open first
    } else {
      words.forEach((word, i) => this.mouth(word, wtimes[i], wdurations[i]))
    }
    await wait(length)
    if (mine === this.turn) this.speaking = false
  }

  private mouth(word: string, delay: number, duration: number) {
    const h = this.head
    const v = h.lipsyncWordsToVisemes(h.lipsyncPreProcessText(word, 'en'), 'en')
    if (!v?.visemes.length) return
    const total = v.times.at(-1)! + v.durations.at(-1)!
    v.visemes.forEach((name, i) => {
      const t = h.animClock + delay + (v.times[i] / total) * duration
      const d = (v.durations[i] / total) * duration
      h.animQueue.push({
        template: { name: 'viseme' },
        ts: [t - Math.min(60, (2 * d) / 3), t + Math.min(25, d / 2), t + d + Math.min(60, d / 2)],
        vs: { [`viseme_${name}`]: [null, name === 'PP' || name === 'FF' ? 0.9 : 0.65, 0] },
      })
    })
  }

  stopSpeaking() {
    this.turn++
    if (this.speaking) this.head.stopSpeaking()
    this.speaking = false
  }

  /** Runs every frame after TalkingHead has posed the skeleton and before it updates the face. */
  private afterPose(dt: number) {
    if (!this.exam) return
    this.exam.update(dt)
    const level = this.exam.pain
    const unchanged = Math.abs(level - this.grimace) < 0.015 && !(level === 0 && this.grimace)
    if (unchanged && (!level || this.speaking === this.wasSpeaking)) return
    this.grimace = level
    this.wasSpeaking = this.speaking
    const set = (shapes: Record<string, number>, strength: number) => {
      for (const [name, most] of Object.entries(shapes)) {
        this.head.setFixedValue(name, level ? Math.max(most * level * strength, this.head.getBaselineValue(name) ?? 0) : null)
      }
    }
    set(GRIMACE_EYES, 1)
    set(GRIMACE_MOUTH, this.speaking ? 0.35 : 1)
  }

  async dispose() {
    this.stopSpeaking()
    // The library can't stop halfway through loading, and it suspends the sound without waiting before it could be closed
    await this.loading.catch(() => {})
    this.head.dispose()
    await this.head.audioCtx.suspend()
    await this.head.audioCtx.close()
  }
}
