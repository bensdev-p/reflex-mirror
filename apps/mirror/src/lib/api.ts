import cardsFile from '@content/mock/cards.json'
import todayFile from '@content/mock/today.json'
import type { Card, ReviewEntry } from './session'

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
export interface AnkiQueue {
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
}

export const defaultSettings: Settings = {
  goal: 100,
  ambientAfterSeconds: 120,
  sleepAfterMinutes: 10,
  use24Hour: false,
}

/** Built-in sample data, so the interface can be developed without the backend. */
export const sample = {
  weather: todayFile.weather as Weather,
  calendar: todayFile.calendar as CalendarEvent,
  anki: cardsFile as AnkiQueue,
  progress: {
    completed: todayFile.progress.completedBefore,
    previousDays: todayFile.progress.previousDays,
  } as Progress,
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(4000),
  })
  if (!response.ok) throw new Error(`${path} failed with ${response.status}`)
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const api = {
  health: () => request<{ status: string }>('health'),
  weather: () => request<Weather>('weather'),
  calendar: () => request<CalendarEvent>('calendar'),
  anki: () => request<AnkiQueue>('anki'),
  progress: () => request<Progress>('progress'),
  settings: () => request<Settings>('settings'),
  saveSettings: (settings: Settings) =>
    request<Settings>('settings', { method: 'PUT', body: JSON.stringify(settings) }),
  addReview: (review: ReviewEntry) =>
    request<void>('reviews', { method: 'POST', body: JSON.stringify(review) }),
  undoReview: (id: string) => request<void>(`reviews/${id}`, { method: 'DELETE' }),
}
