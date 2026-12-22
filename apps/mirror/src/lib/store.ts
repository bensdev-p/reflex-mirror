import { create } from 'zustand'
import {
  api,
  defaultSettings,
  sample,
  type CalendarEvent,
  type Progress,
  type SampleCards,
  type Settings,
  type Weather,
} from './api'
import * as session from './session'
import { stationById, stations } from './stations'
import type { Card, Rating, Session } from './session'

export type Fault = 'weather' | 'anki' | 'patient'

interface State {
  route: string
  /** False when the backend is unreachable and the built-in sample data is in use. */
  backendOnline: boolean
  /** True once the first attempt to reach the backend is over, so the settings are the real ones. */
  started: boolean
  /** Each service is null when it failed, so one failure never hides the others. */
  weather: Weather | null
  calendar: CalendarEvent | null
  cards: SampleCards | null
  progress: Progress
  settings: Settings
  session: Session | null
  /** The last finished review, for the summary screen. */
  summary: { cards: number; ms: number } | null
  /** The patient being seen, and what was asked and examined so far. */
  station: string
  asked: string[]
  /** What the student thinks it is. */
  diagnosis: string | null
  /** Failures switched on from the developer panel. */
  faults: Record<Fault, boolean>
  roomPreview: boolean
}

const readRoute = () => window.location.hash.replace(/^#\/?/, '') || 'ambient'

export const useStore = create<State>(() => ({
  route: readRoute(),
  backendOnline: false,
  started: false,
  ...sample,
  settings: defaultSettings,
  session: null,
  summary: null,
  station: stations[0].id,
  asked: [],
  diagnosis: null,
  faults: { weather: false, anki: false, patient: false },
  roomPreview: true,
}))

const { getState: get, setState: set } = useStore

window.addEventListener('hashchange', () => set({ route: readRoute() }))

export const navigate = (route: string) => {
  window.location.hash = `/${route}`
}

/** Loads every service on its own. If the backend is missing, sample data stays in place. */
export async function loadServices() {
  try {
    await api.health()
  } catch {
    set({ backendOnline: false, started: true })
    return
  }
  const [weather, calendar, cards, progress, settings] = await Promise.allSettled([
    api.weather(),
    api.calendar(),
    api.sampleCards(),
    api.progress(),
    api.settings(),
  ])
  const value = <T>(result: PromiseSettledResult<T>) => (result.status === 'fulfilled' ? result.value : null)
  set({
    backendOnline: true,
    started: true,
    weather: value(weather),
    calendar: value(calendar),
    cards: value(cards),
    progress: value(progress) ?? get().progress,
    settings: value(settings) ?? get().settings,
  })
}

export async function saveSettings(change: Partial<Settings>) {
  const settings = { ...get().settings, ...change }
  set({ settings })
  if (!get().backendOnline) return
  try {
    await api.saveSettings(settings)
  } catch (error) {
    reportFailure(error)
  }
}

/** Today's count comes from Anki or from the sample log, depending on the card setting. */
export async function loadProgress() {
  try {
    set({ progress: await api.progress() })
  } catch (error) {
    reportFailure(error)
  }
}

const reportFailure = (error: unknown) => console.error('The backend request failed', error)

export const addToProgress = (amount: number) =>
  set(({ progress }) => ({ progress: { ...progress, completed: progress.completed + amount } }))

export function beginReview(label: string, cards: Card[], options?: { limit?: number; limitMs?: number }) {
  set({ session: session.startSession(label, cards, Date.now(), options) })
  navigate('review/session')
}

export function updateSession(change: (s: Session) => Session) {
  const current = get().session
  if (current) set({ session: change(current) })
}

export function rateCard(rating: Rating) {
  const current = get().session
  if (!current) return
  const next = session.rate(current, rating, Date.now(), crypto.randomUUID())
  if (next === current) return
  set({ session: next })
  if (rating !== 'again') addToProgress(1)
  const entry = next.log.at(-1)
  if (entry && get().backendOnline) api.addReview(entry).catch(reportFailure)
  if (session.isFinished(next)) {
    set({ summary: { cards: next.done, ms: session.studied(next, Date.now()) } })
    navigate('review/complete')
  }
}

/** Stops early and keeps what was done. */
export function endSession() {
  const current = get().session
  if (!current) return
  set({ session: null, summary: { cards: current.done, ms: session.studied(current, Date.now()) } })
  navigate(current.log.length > 0 ? 'review/complete' : 'home')
}

export function undoRating() {
  const current = get().session
  if (!current) return
  const { session: next, removed } = session.undo(current, Date.now())
  if (!removed) return
  set({ session: next })
  if (removed.rating !== 'again') addToProgress(-1)
  if (get().backendOnline) api.undoReview(removed.id).catch(reportFailure)
}

export const addToVisit = (done: string[]) => set(({ asked }) => ({ asked: [...new Set([...asked, ...done])] }))

export function enterRoom(station: string) {
  set({ station, asked: [], diagnosis: null })
  navigate('practice/room')
}

export function diagnose(diagnosis: string) {
  set({ diagnosis })
  navigate('practice/feedback')
}

export const useStation = () => stationById(useStore((s) => s.station))
