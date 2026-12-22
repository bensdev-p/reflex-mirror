/** Only the parts of TalkingHead that Reflex uses. The library ships without types. */
declare module '@met4citizen/talkinghead' {
  import type { Bone, Object3D, PerspectiveCamera, Scene } from 'three'
  import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'

  export interface QueuedAnimation {
    template: { name: string }
    ts: number[]
    vs: Record<string, unknown[]>
  }
  export interface MoodAnimation {
    name: string
    delay?: number[]
    vs?: Record<string, unknown[]>
  }
  interface Visemes {
    visemes: string[]
    times: number[]
    durations: number[]
  }

  export class TalkingHead {
    constructor(
      node: HTMLElement,
      options: {
        avatarOnly: true
        avatarOnlyScene: Scene
        avatarOnlyCamera: PerspectiveCamera
        lipsyncModules: string[]
        lipsyncLang: string
        update: (milliseconds: number) => void
      },
    )
    armature: Object3D
    objectHips: Bone
    audioCtx: AudioContext
    lipsync: Record<string, unknown>
    poseTemplates: Record<string, object>
    poseName: string
    animMoods: Record<string, { baseline: object; speech: object; anims: MoodAnimation[] }>
    animQueue: QueuedAnimation[]
    animClock: number
    speechQueue: unknown[]
    isSpeaking: boolean
    showAvatar(avatar: object, onProgress: null, onLoad: (gltf: GLTF) => void): Promise<void>
    setMood(name: string): void
    setPoseFromTemplate(pose: object, milliseconds: number): void
    speakAudio(speech: { audio: AudioBuffer; words: string[]; wtimes: number[]; wdurations: number[] }): void
    stopSpeaking(): void
    lipsyncPreProcessText(text: string, language: string): string
    lipsyncWordsToVisemes(text: string, language: string): Visemes | undefined
    getBaselineValue(shape: string): number | undefined
    setFixedValue(shape: string, value: number | null): void
    animate(milliseconds: number): void
    dispose(): void
  }
}
declare module '@met4citizen/talkinghead/modules/lipsync-en.mjs' {
  export class LipsyncEn {}
}
