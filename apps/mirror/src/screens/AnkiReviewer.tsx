import { ChevronsDown } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { CardFrame } from '../card/CardFrame'
import { ratingStyles, ReviewFrame } from '../components/ReviewFrame'
import { MainButton } from '../components/ui'
import { catchUp, endAnki, isFresh, pauseAnki, rateAnki, resumeAnki, revealAnki, undoAnki, useAnki } from '../lib/ankiReview'
import { useNow } from '../lib/clock'
import { ankiProblem } from '../lib/decks'
import { useIdle } from '../lib/idle'
import { useReviewControls } from '../lib/reviewControls'
import { isPaused, studied } from '../lib/session'
import { navigate, useStore } from '../lib/store'
import { ReviewProblem } from './ReviewProblem'

const RETRY_MS = 3000
/** Long enough to do your hair. After this the review waits on the home screen and syncs. */
const LEFT_MS = 15 * 60_000

export function AnkiReviewer() {
  const anki = useAnki()
  const broken = useStore((s) => s.faults.anki)
  const now = useNow()
  const [scrolls, setScrolls] = useState(0)
  const [more, setMore] = useState(false)
  const card = anki.review?.card ?? null
  const paused = isPaused(anki)
  const stuck = anki.problem !== null

  useEffect(() => {
    // The card is missing after a page reload, and may be old after a visit to another screen.
    if (!isFresh()) void catchUp()
    resumeAnki()
    return pauseAnki
  }, [])

  useEffect(() => {
    if (!stuck) return
    const retry = window.setInterval(() => void catchUp(), RETRY_MS)
    return () => window.clearInterval(retry)
  }, [stuck])

  useIdle(LEFT_MS, () => navigate('home'))

  const togglePause = () => (paused ? resumeAnki() : pauseAnki())
  const scroll = () => setScrolls((n) => n + 1)
  const { show, rate } = useReviewControls({
    active: card !== null && !stuck && !broken,
    paused,
    revealed: card?.revealed ?? false,
    onReveal: () => void revealAnki(),
    onRate: (rating) => void rateAnki(rating),
    onUndo: () => void undoAnki(),
    onTogglePause: togglePause,
    onEnd: endAnki,
    onScroll: scroll,
  })
  const onMore = useCallback((value: boolean) => setMore(value), [])

  if (stuck || broken) {
    const problem = ankiProblem(anki.problem?.kind ?? 'offline', anki.problem?.message ?? '', anki.status?.profile)
    return <ReviewProblem title={problem.title} detail={`${problem.detail} Your place is saved.`} />
  }
  if (!card || !anki.review) return null

  return (
    <ReviewFrame
      label={anki.review.deck}
      done={anki.review.reviewed}
      total={anki.review.limit}
      remainingMs={anki.limitMs === null ? null : anki.limitMs - studied(anki, Math.max(now, anki.runningSince ?? 0))}
      limitMs={anki.limitMs}
      paused={paused}
      canUndo={anki.review.reviewed > 0}
      onUndo={() => void undoAnki()}
      onTogglePause={togglePause}
    >
      <article className="-mx-10 my-10 flex h-[calc(100%-5rem)] w-[calc(100%+5rem)] flex-col rounded-[56px] bg-glass p-8">
        <div className="flex h-14 shrink-0 items-center justify-between px-6 text-[34px]">
          <p className="truncate font-medium text-lavender">{anki.notice ?? card.deck}</p>
          {more && (
            <button className="flex shrink-0 items-center gap-3 rounded-full px-5 text-muted" onClick={scroll}>
              <ChevronsDown size={38} /> More
            </button>
          )}
        </div>
        <div className="mt-4 min-h-0 flex-1 overflow-hidden rounded-[32px]">
          <CardFrame card={card} scrollSignal={scrolls} onMore={onMore} />
        </div>
        <div className="mt-6 h-36 shrink-0">
          {card.revealed ? (
            <div className="grid h-full auto-cols-fr grid-flow-col gap-5">
              {ratingStyles.map(({ rating, label, color }) => {
                const offered = card.ratings.find((r) => r.rating === rating)
                return (
                  offered && (
                    <button
                      key={rating}
                      onClick={() => rate(rating)}
                      className={`flex flex-col items-center justify-center gap-2 rounded-[28px] leading-none text-ink active:brightness-90 ${color}`}
                    >
                      <span className="text-[42px] font-semibold">{label}</span>
                      <span className="text-[30px]">{offered.interval}</span>
                    </button>
                  )
                )
              })}
            </div>
          ) : (
            <MainButton className="h-full py-0" onClick={show}>
              Show answer
            </MainButton>
          )}
        </div>
      </article>
    </ReviewFrame>
  )
}
