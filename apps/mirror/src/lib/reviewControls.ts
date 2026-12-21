import { useRef } from 'react'
import { useRemote, type Action } from './remote'
import type { Rating } from './session'

const ratings: Partial<Record<Action, Rating>> = { left: 'again', down: 'hard', primary: 'good', right: 'easy' }

/** A second press right after the answer appears is an accident, not a rating. */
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
  onScroll?: () => void
}) {
  const revealedAt = useRef(0)

  const show = () => {
    revealedAt.current = Date.now()
    review.onReveal()
  }
  const rate = (rating: Rating) => {
    if (Date.now() - revealedAt.current >= SETTLE_MS) review.onRate(rating)
  }

  useRemote((action) => {
    if (!review.active || action === 'home') return false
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
  })

  return { show, rate }
}
