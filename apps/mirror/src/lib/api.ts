import cardsFile from '@content/mock/cards.json'
import todayFile from '@content/mock/today.json'
import type { Card, Rating, ReviewEntry } from './session'

export interface Weather {
  temperature: number
  unit: string
  condition: string
}
export interface CalendarEvent {
  title: string
  time: string
  location: string
}
/** The built-in cards, used until Anki is switched on. */
export interface SampleCards {
  decks: { id: string; name: string }[]
  cards: Card[]
}
export interface Progress {
  completed: number
  previousDays: number[]
}
export interface Settings {
  goal: number
  ambientAfterSeconds: number
  sleepAfterMinutes: number
  use24Hour: boolean
  cards: 'sample' | 'anki'
  cardColors: 'mirror' | 'deck'
  cardZoom: number
  voice: boolean
}

export interface AnkiStatus {
  state: string
  message: string
  profile: string
}
/** `off` means the Anki profile isn't signed in. `choice` means Anki is asking a person what to keep. */
export interface AnkiSync {
  state: 'off' | 'synced' | 'failed' | 'choice'
  message: string
  at: string
}
export interface AnkiSafety {
  backup: string | null
  sync: AnkiSync | null
}
export interface AnkiDeck {
  id: string
  name: string
  due: number
}
/** The card Anki is showing. Its HTML comes from shared decks, so only `CardFrame` may render it. */
export interface AnkiCard {
  id: string
  deck: string
  template: number
  revealed: boolean
  html: string
  ratings: { rating: Rating; interval: string }[]
}
export interface AnkiReview {
  deck: string
  limit: number | null
  reviewed: number
  card: AnkiCard | null
  /** Something to mention when the review starts. */
  warning?: string | null
}

export interface VoiceModel {
  state: 'unsupported' | 'missing' | 'downloading' | 'failed' | 'ready'
  progress: number
  message: string
}

export const defaultSettings: Settings = {
  goal: 100,
  ambientAfterSeconds: 120,
  sleepAfterMinutes: 10,
  use24Hour: false,
  cards: 'sample',
  cardColors: 'mirror',
  cardZoom: 2.2,
  voice: false,
}

/** Built-in sample data, so the interface can be developed without the backend. */
export const sample = {
  weather: todayFile.weather as Weather,
  calendar: todayFile.calendar as CalendarEvent,
  cards: cardsFile as SampleCards,
  progress: {
    completed: todayFile.progress.completedBefore,
    previousDays: todayFile.progress.previousDays,
  } as Progress,
}

/** `kind` comes from the backend, or is `backend` when the backend itself didn't answer. */
export class ApiError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 12_000): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new ApiError('backend', "Reflex's backend isn't answering.")
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new ApiError(problem?.error ?? 'backend', problem?.message ?? `${path} failed with ${response.status}`)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const api = {
  health: () => request<{ status: string }>('health'),
  weather: () => request<Weather>('weather'),
  calendar: () => request<CalendarEvent>('calendar'),
  sampleCards: () => request<SampleCards>('sample'),
  progress: () => request<Progress>('progress', undefined, 45_000),
  settings: () => request<Settings>('settings'),
  saveSettings: (settings: Settings) =>
    request<Settings>('settings', { method: 'PUT', body: JSON.stringify(settings) }),
  addReview: (review: ReviewEntry) =>
    request<void>('reviews', { method: 'POST', body: JSON.stringify(review) }),
  undoReview: (id: string) => request<void>(`reviews/${id}`, { method: 'DELETE' }),
  voice: () => request<VoiceModel>('voice'),
  downloadVoice: () => request<VoiceModel>('voice/download', { method: 'POST' }),
}

/** Any of these may have to wait for a sync, which the backend stops after about 30 seconds. */
const anki = <T,>(path: string, init?: RequestInit) => request<T>(`anki/${path}`, init, 45_000)
const post = <T,>(path: string, body?: object) =>
  anki<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) })

export const ankiApi = {
  status: () => request<AnkiStatus>('anki/status'),
  decks: () => anki<AnkiDeck[]>('decks'),
  safety: () => anki<AnkiSafety>('safety'),
  start: (deck: string, limit: number | null) => post<AnkiReview>('review', { deck, limit }),
  current: () => anki<AnkiReview | null>('review'),
  end: () => anki<AnkiSync>('review', { method: 'DELETE' }),
  stepAway: () => post<AnkiSync | null>('review/away'),
  reveal: (cardId: string) => post<AnkiReview>('review/reveal', { cardId }),
  answer: (body: { id: string; cardId: string; rating: Rating }) => post<AnkiReview>('review/answer', body),
  undo: () => post<AnkiReview>('review/undo'),
  restartTimer: () => post<void>('review/timer'),
  playAudio: () => post<void>('review/audio'),
}
