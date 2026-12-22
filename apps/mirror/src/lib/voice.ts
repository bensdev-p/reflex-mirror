import { useEffect } from 'react'
import { create } from 'zustand'
import { api, type VoiceModel } from './api'
import { dispatch } from './remote'
import { hearSpeech } from './speech'
import { useStore } from './store'
import { actionFor, type Command } from './voiceRules'

const RATE = 16_000
const RETRY_MS = 3000

export type VoiceState = 'off' | 'starting' | 'listening' | 'blocked' | 'noMicrophone' | 'stopped'

interface Heard {
  text: string
  /** Null when it wasn't a command, or did nothing here. */
  command: Command | null
  /** True when the patient reacted to it. */
  answered?: boolean
  /** Why it wasn't turned into text. */
  ignored?: 'long' | 'noise'
}

interface State {
  state: VoiceState
  heard: Heard | null
  /** The recognizer's files, which are downloaded once. */
  model: VoiceModel | null
  /** The name of the open microphone. */
  microphone: string
  /** The microphone to prefer. Empty means the browser's own choice. */
  chosen: string
  /** How loud it is right now, from 0 to 1. */
  level: number
  /** True after several seconds without any sound at all, which a working microphone never has. */
  silent: boolean
}

const CHOSEN = 'reflex.microphone'
const SILENT_MS = 5000
/** Louder than the last digit of a muted input, quieter than any real room. */
const SILENCE = 3 / 32768
const noSound = { microphone: '', level: 0, silent: false }

export const useVoice = create<State>(() => ({
  state: 'off',
  heard: null,
  model: null,
  chosen: window.localStorage.getItem(CHOSEN) ?? '',
  ...noSound,
}))
const { getState: get, setState: set } = useVoice

/** Lets the idle timers know that someone is there. */
export const VOICE_EVENT = 'reflex:voice'

const openMicrophone = () =>
  navigator.mediaDevices.getUserMedia({
    // The recognizer copes with noise by itself, and the browser's cleaning can remove quiet words.
    audio: {
      deviceId: get().chosen ? { ideal: get().chosen } : undefined,
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true,
    },
  })

const microphoneProblem = (error: unknown): VoiceState =>
  (error as DOMException).name === 'NotAllowedError' ? 'blocked' : 'noMicrophone'

let patientSpeaking = false

/** While the patient talks, silence is sent instead of the microphone. Otherwise he would answer himself. */
export const setPatientSpeaking = (speaking: boolean) => {
  patientSpeaking = speaking
}

/** Listens until the returned function is called, which also turns the microphone off. */
function listen(conversation: boolean) {
  let over = false
  let microphone: MediaStream | undefined
  let audio: AudioContext | undefined
  let socket: WebSocket | undefined
  let retry: number | undefined

  const release = () => {
    socket?.close()
    microphone?.getTracks().forEach((track) => track.stop())
    void audio?.close()
    socket = microphone = audio = undefined
  }
  const fail = (state: VoiceState) => {
    if (over) return
    release()
    set({ state, ...noSound })
    window.clearTimeout(retry)
    retry = window.setTimeout(() => void start(), RETRY_MS)
  }

  async function start() {
    let mic: MediaStream
    try {
      mic = await openMicrophone()
    } catch (error) {
      return fail(microphoneProblem(error))
    }
    if (over) return mic.getTracks().forEach((track) => track.stop())
    microphone = mic
    const [track] = mic.getTracks()
    track.onended = () => fail('noMicrophone')
    set({ microphone: track.label })

    const context = new AudioContext({ sampleRate: RATE })
    audio = context
    void context.resume()
    try {
      await context.audioWorklet.addModule('/microphone.js')
    } catch {
      return fail('stopped')
    }
    if (over || audio !== context) return
    const worklet = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0 })
    context.createMediaStreamSource(mic).connect(worklet)

    const connection = new WebSocket(
      `${window.location.origin.replace(/^http/, 'ws')}/api/voice/listen${conversation ? '?conversation=true' : ''}`,
    )
    socket = connection
    let lastSound = Date.now()
    worklet.port.onmessage = ({ data }) => {
      const level = new Int16Array(data).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0) / 32768
      if (level > SILENCE) lastSound = Date.now()
      set({ level, silent: Date.now() - lastSound > SILENT_MS })
      if (connection.readyState === WebSocket.OPEN) connection.send(patientSpeaking ? new ArrayBuffer(data.byteLength) : data)
    }
    connection.onclose = () => {
      if (socket === connection) fail('stopped')
    }
    connection.onmessage = ({ data }) => {
      const message = JSON.parse(data)
      if (message.ready) return set({ state: 'listening' })
      const command: Command | null = message.command
      const action = command ? actionFor(command, useStore.getState().route) : undefined
      const used = action !== undefined && dispatch(action, Date.now() - message.ago)
      const answered = conversation && !used && !!message.text && hearSpeech(message.text, true)
      set({ heard: { text: message.text, command: used ? message.command : null, answered, ignored: message.ignored } })
      if (used) window.dispatchEvent(new Event(VOICE_EVENT))
    }
  }

  set({ state: 'starting' })
  void start()
  return () => {
    over = true
    window.clearTimeout(retry)
    release()
    set({ state: 'off', heard: null, ...noSound })
  }
}

export function useListening(on: boolean, conversation: boolean) {
  const chosen = useVoice((s) => s.chosen)
  useEffect(() => (on ? listen(conversation) : undefined), [on, conversation, chosen])
}

export function chooseMicrophone(id: string) {
  window.localStorage.setItem(CHOSEN, id)
  set({ chosen: id })
}

/** Asks for the microphone while the person is there to answer, then lets go of it. */
export async function askForMicrophone() {
  try {
    ;(await openMicrophone()).getTracks().forEach((track) => track.stop())
    set({ state: 'off' })
  } catch (error) {
    set({ state: microphoneProblem(error) })
  }
}

/** Follows the recognizer's files while a screen needs to know, and downloads them if asked to. */
export function useVoiceModel(wanted: boolean, online: boolean) {
  useEffect(() => {
    if (!wanted || !online) return
    let asked = false
    const check = async () => {
      try {
        let model = await api.voice()
        if (['missing', 'failed'].includes(model.state) && !asked) {
          asked = true
          model = await api.downloadVoice()
        }
        set({ model })
      } catch {
        set({ model: null })
      }
    }
    void check()
    const timer = window.setInterval(() => {
      if (get().model?.state !== 'ready') void check()
    }, 1000)
    return () => window.clearInterval(timer)
  }, [wanted, online])
}

export function voiceDetail(online: boolean, on: boolean, state: VoiceState, model: VoiceModel | null) {
  if (!online) return 'Needs the backend running'
  if (!on) return 'Uses the microphone in reviews and with patients'
  if (model?.state === 'unsupported') return "Couldn't be installed on this computer"
  if (model?.state === 'downloading') return `Downloading once, ${Math.round(model.progress * 100)}%`
  if (model?.state === 'failed') return `${model.message} Switch off and on to retry.`
  if (state === 'blocked') return 'Allow the microphone beside the web address'
  if (state === 'noMicrophone') return 'No microphone found'
  return 'Listens on Today, in reviews and with patients'
}
