export type Rating = 'again' | 'hard' | 'good' | 'easy'

export interface Card {
  id: string
  deck: string
  front: string
  back: string
  highlight?: string
  extra?: string
}

export interface ReviewEntry {
  id: string
  cardId: string
  rating: Rating
}

/** Counts study time and skips pauses. */
export interface Clock {
  studiedMs: number
  /** When the running stretch started. Null while paused. */
  runningSince: number | null
}

/** One sample review session. Every function here returns a new session and never changes its input. */
export interface Session extends Clock {
  label: string
  total: number
  queue: Card[]
  revealed: boolean
  done: number
  log: ReviewEntry[]
  /** The session as it was before the last rating, for undo. */
  previous: Session | null
  /** Timed sessions end after the current card once this many ms have been studied. */
  limitMs: number | null
}

/** How many cards later an "Again" card returns. */
const AGAIN_GAP = 3

export function startSession(
  label: string,
  cards: Card[],
  now: number,
  options: { limit?: number; limitMs?: number } = {},
): Session {
  const queue = cards.slice(0, options.limit)
  return {
    label,
    total: queue.length,
    queue,
    revealed: false,
    done: 0,
    log: [],
    previous: null,
    limitMs: options.limitMs ?? null,
    studiedMs: 0,
    runningSince: now,
  }
}

export const studied = (s: Clock, now: number) =>
  s.studiedMs + (s.runningSince === null ? 0 : now - s.runningSince)

export const isPaused = (s: Clock) => s.runningSince === null

export const isFinished = (s: Session) => s.queue.length === 0

export const reveal = (s: Session): Session => ({ ...s, revealed: true })

export const pause = <T extends Clock>(s: T, now: number): T => ({
  ...s,
  studiedMs: studied(s, now),
  runningSince: null,
})

export const resume = <T extends Clock>(s: T, now: number): T =>
  s.runningSince === null ? { ...s, runningSince: now } : s

export function rate(s: Session, rating: Rating, now: number, id: string): Session {
  const [card, ...rest] = s.queue
  if (!card || !s.revealed) return s
  const outOfTime = s.limitMs !== null && studied(s, now) >= s.limitMs
  const queue = outOfTime
    ? []
    : rating === 'again'
      ? [...rest.slice(0, AGAIN_GAP), card, ...rest.slice(AGAIN_GAP)]
      : rest
  const next: Session = {
    ...s,
    queue,
    revealed: false,
    done: rating === 'again' ? s.done : s.done + 1,
    log: [...s.log, { id, cardId: card.id, rating }],
    previous: s,
  }
  return queue.length === 0 ? pause(next, now) : next
}

/** Returns to the last rated card with its answer showing. Study time is kept. */
export function undo(s: Session, now: number): { session: Session; removed: ReviewEntry | null } {
  const removed = s.log.at(-1)
  if (!s.previous || !removed) return { session: s, removed: null }
  return {
    session: { ...s.previous, studiedMs: studied(s, now), runningSince: now },
    removed,
  }
}
