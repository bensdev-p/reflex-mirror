import { useRef } from 'react'
import { useRemote, type Action } from './remote'
import type { Rating } from './session'

const ratings: Partial<Record<Action, Rating>> = {
  left: 'again',
  down: 'hard',
  primary: 'good',
  right: 'easy',
  again: 'again',
  hard: 'hard',
  good: 'good',
  easy: 'easy',
}

const spoken = new Set<Action>(['show', 'again', 'hard', 'good', 'easy', 'pause', 'resume', 'start', 'end'])

/** A second press right after the answer appears is an accident, not a rating. So is a word said before it. */
const SETTLE_MS = 350

/** Maps the remote to a review, the same way for sample cards and Anki. */
export function useReviewControls(review: {
  /** False while there is no card to act on. */
  active: boolean
  paused: boolean
  revealed: boolean
  onReveal: () => void
  onRate: (rating: Rating) => void
  onUndo: () => void
  onTogglePause: () => void
  onEnd: () => void
  onScroll?: () => void
}) {
  const revealedAt = useRef(0)

  const show = () => {
    revealedAt.current = Date.now()
    review.onReveal()
  }
  const rate = (rating: Rating, at = Date.now()) => {
    if (at - revealedAt.current < SETTLE_MS) return false
    review.onRate(rating)
    return true
  }

  const button = (action: Action) => {
    if (action === 'hold' || review.paused) review.onTogglePause()
    else if (action === 'undo') review.onUndo()
    else if (action === 'up') review.onScroll?.()
    else if (!review.revealed) {
      if (action === 'primary') show()
    } else {
      const rating = ratings[action]
      if (rating) rate(rating)
    }
    return true
  }

  /** Returns false for a word that has no use right now, so the mirror doesn't claim it did something. */
  const word = (action: Action, at: number) => {
    if (action === 'end') review.onEnd()
    else if (action === 'pause' || action === 'resume') {
      if (review.paused === (action === 'pause')) return false
      review.onTogglePause()
    } else if (review.paused) return false
    else if (action === 'show') {
      if (review.revealed) return false
      show()
    } else {
      const rating = ratings[action]
      return review.revealed && rating !== undefined && rate(rating, at)
    }
    return true
  }

  useRemote((action, at) => {
    if (!review.active || action === 'home') return false
    return spoken.has(action) ? word(action, at) : button(action)
  })

  return { show, rate }
}
