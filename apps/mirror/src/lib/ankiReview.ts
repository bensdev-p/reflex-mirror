import { create } from 'zustand'
import { ankiApi, ApiError, type AnkiDeck, type AnkiReview, type AnkiStatus, type AnkiSync } from './api'
import * as clock from './session'
import type { Clock, Rating } from './session'
import { addToProgress, loadProgress, navigate, useStore } from './store'

interface State extends Clock {
  status: AnkiStatus | null
  decks: AnkiDeck[]
  /** What Anki is showing. Null when no session is open. */
  review: AnkiReview | null
  label: string
  limitMs: number | null
  busy: boolean
  /** True while Anki syncs and gets the first card ready. */
  starting: boolean
  /** How the sync after the last review went. Null while it is running. */
  sync: AnkiSync | null
  /** When `review` last came from Anki. */
  updatedAt: number
  /** Why the review can't continue right now. It retries by itself. */
  problem: ApiError | null
  /** A short note when Anki and the mirror disagreed and the mirror caught up. */
  notice: string | null
  /** A rating that hasn't been confirmed. Sending it again with the same id is safe. */
  unconfirmed: { id: string; cardId: string; rating: Rating } | null
}

const closed = {
  review: null,
  busy: false,
  starting: false,
  sync: null,
  updatedAt: 0,
  problem: null,
  notice: null,
  unconfirmed: null,
  limitMs: null,
  studiedMs: 0,
  runningSince: null,
}

export const useAnki = create<State>(() => ({ status: null, decks: [], label: '', ...closed }))

const { getState: get, setState: set } = useAnki

const LAST_DECK = 'reflex.lastDeck'
export const lastDeck = () => window.localStorage.getItem(LAST_DECK)

/** Checks the connection. Decks and progress load when it opens, or when `everything` is asked for. */
export async function checkAnki(everything = false) {
  if (get().starting) return
  let status: AnkiStatus
  try {
    status = await ankiApi.status()
  } catch (error) {
    status = { state: 'backend', message: (error as Error).message, profile: '' }
  }
  const opened = status.state === 'ready' && get().status?.state !== 'ready'
  if (status.state === 'ready' && (opened || everything)) {
    const before = get().review
    try {
      const [decks, review] = await Promise.all([ankiApi.decks(), ankiApi.current(), loadProgress()])
      set({ decks })
      if (get().starting) return
      // A review that started while this was loading is newer than the answer.
      if (!get().busy && get().review === before) set({ review })
    } catch (error) {
      status = { ...status, state: error instanceof ApiError ? error.kind : 'offline', message: (error as Error).message }
    }
  }
  set({ status })
}

/** Runs one request at a time and decides what each kind of failure means. */
async function send(request: () => Promise<AnkiReview | null>) {
  if (get().busy) return
  set({ busy: true, notice: null })
  try {
    const review = await request()
    set({ review, updatedAt: Date.now(), problem: null, unconfirmed: null })
    if (!review) return navigate('review')
    const outOfTime = get().limitMs !== null && clock.studied(get(), Date.now()) >= get().limitMs!
    if (!review.card || (outOfTime && !review.card.revealed && review.reviewed > 0)) finish()
  } catch (error) {
    await handleFailure(error as ApiError)
  } finally {
    set({ busy: false })
  }
}

async function handleFailure(error: ApiError) {
  if (error.kind === 'noSession') {
    set(closed)
    navigate('review')
  } else if (['conflict', 'invalidState', 'vetoed'].includes(error.kind)) {
    // Nothing was rated. Show whatever Anki has on screen now.
    set({ unconfirmed: null, notice: error.message })
    try {
      set({ review: await ankiApi.current(), problem: null })
    } catch (again) {
      set({ problem: again as ApiError })
    }
  } else {
    set({ problem: error })
  }
}

export async function startAnki(
  deck: AnkiDeck,
  { limit = null, limitMs = null }: { limit?: number | null; limitMs?: number | null },
) {
  window.localStorage.setItem(LAST_DECK, deck.id)
  if (get().busy) return
  set({ ...closed, starting: true, label: deck.name, limitMs })
  await send(async () => {
    const review = await ankiApi.start(deck.id, limit)
    set({ runningSince: Date.now(), notice: review.warning ?? null })
    return review
  })
  set({ starting: false })
  if (get().review?.card) navigate('review/session')
  else if (get().problem) void checkAnki()
}

/** A card that was just loaded needs no second look, and asking would swallow the first key press. */
export const isFresh = () => get().review !== null && Date.now() - get().updatedAt < 2000

/** Used on opening the screen, after a page reload, and every few seconds while something is wrong. */
export function catchUp() {
  const { unconfirmed } = get()
  return send(async () => {
    if (!unconfirmed) return ankiApi.current()
    const review = await ankiApi.answer(unconfirmed)
    countRating()
    return review
  })
}

export function revealAnki() {
  const card = get().review?.card
  return card && send(() => ankiApi.reveal(card.id))
}

export function rateAnki(rating: Rating) {
  const card = get().review?.card
  if (!card?.revealed || get().busy || !card.ratings.some((r) => r.rating === rating)) return
  const answer = { id: crypto.randomUUID(), cardId: card.id, rating }
  set({ unconfirmed: answer })
  return send(async () => {
    const review = await ankiApi.answer(answer)
    countRating()
    return review
  })
}

// Anki counts every rating as a review, including Again.
const countRating = () => addToProgress(1)

export const undoAnki = () =>
  send(async () => {
    const review = await ankiApi.undo()
    addToProgress(-1)
    return review
  })

export const pauseAnki = () => set((s) => clock.pause(s, Date.now()))

export function resumeAnki() {
  if (!clock.isPaused(get())) return
  set((s) => clock.resume(s, Date.now()))
  ankiApi.restartTimer().catch(() => undefined)
}

export const playAnkiAudio = () => void ankiApi.playAudio().catch(() => undefined)

/** Stops early. The rest of the cards stay due in Anki. */
export function endAnki() {
  const { busy, review } = get()
  if (busy || !review) return
  finish()
  if (review.reviewed === 0) navigate('home')
}

function finish() {
  const { review } = get()
  useStore.setState({ summary: { cards: review?.reviewed ?? 0, ms: clock.studied(get(), Date.now()) } })
  set(closed)
  navigate('review/complete')
  void ankiApi
    .end()
    .then(
      (sync) => set({ sync }),
      () => undefined,
    )
    .then(loadProgress)
}

/** Syncs a review that was left unfinished, so its ratings reach other devices. */
export function stepAway() {
  if (get().review?.reviewed && !get().busy) ankiApi.stepAway().catch(() => undefined)
}
