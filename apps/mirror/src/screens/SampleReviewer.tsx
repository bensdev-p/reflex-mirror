import { motion } from 'motion/react'
import { useEffect } from 'react'
import { ratingStyles, ReviewFrame } from '../components/ReviewFrame'
import { MainButton } from '../components/ui'
import { useNow } from '../lib/clock'
import { useReviewControls } from '../lib/reviewControls'
import { isFinished, isPaused, pause, resume, reveal, studied } from '../lib/session'
import { endSession, navigate, rateCard, undoRating, updateSession, useStore } from '../lib/store'
import { ReviewProblem } from './ReviewProblem'

export function SampleReviewer() {
  const session = useStore((s) => s.session)
  const cards = useStore((s) => s.cards)
  const broken = useStore((s) => s.faults.anki)
  const now = useNow()
  const active = session !== null && !isFinished(session)
  const paused = session !== null && isPaused(session)

  useEffect(() => {
    // Only checks when the screen opens. Finishing a session navigates by itself.
    if (!active) navigate('review')
  }, [])

  // Leaving the screen pauses the clock, and coming back resumes it.
  useEffect(() => {
    updateSession((s) => (isFinished(s) ? s : resume(s, Date.now())))
    return () => updateSession((s) => (isFinished(s) ? s : pause(s, Date.now())))
  }, [])

  const togglePause = () => updateSession((s) => (isPaused(s) ? resume(s, Date.now()) : pause(s, Date.now())))
  const { show, rate } = useReviewControls({
    active: active && !broken,
    paused,
    revealed: session?.revealed ?? false,
    onReveal: () => updateSession(reveal),
    onRate: rateCard,
    onUndo: undoRating,
    onTogglePause: togglePause,
    onEnd: endSession,
  })

  if (!active) return null
  if (broken) return <ReviewProblem title="The cards went away" detail="Your place is saved. This session continues when they are back." />

  const card = session.queue[0]
  return (
    <ReviewFrame
      label={session.label}
      done={session.done}
      total={session.total}
      remainingMs={session.limitMs === null ? null : session.limitMs - studied(session, Math.max(now, session.runningSince ?? 0))}
      limitMs={session.limitMs}
      paused={paused}
      canUndo={session.log.length > 0}
      onUndo={undoRating}
      onTogglePause={togglePause}
    >
      <motion.article
        key={`${card.id}-${session.log.length}`}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="-mx-6 w-[calc(100%+3rem)] rounded-[56px] bg-glass p-16"
      >
        <p className="text-[38px] font-medium text-lavender">{cards?.decks.find((d) => d.id === card.deck)?.name}</p>
        {session.revealed ? (
          <div aria-live="polite">
            <p className="mt-6 text-[44px] leading-tight font-light">{card.front}</p>
            <p className="mt-12 text-[80px] leading-[1.08] font-semibold tracking-tight text-mint">{card.back}</p>
            {card.highlight && <p className="mt-2 text-[116px] leading-none font-semibold text-mint">{card.highlight}</p>}
            {card.extra && <p className="mt-12 border-t-2 border-edge pt-10 text-[42px] leading-snug font-light">{card.extra}</p>}
            <div className="mt-14 grid grid-cols-4 gap-5">
              {ratingStyles.map(({ rating, label, color }) => (
                <button
                  key={rating}
                  onClick={() => rate(rating)}
                  className={`rounded-[28px] py-9 text-[42px] leading-none font-semibold text-ink active:brightness-90 ${color}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <p className="mt-8 mb-16 text-[80px] leading-[1.12] font-semibold tracking-tight text-pretty">{card.front}</p>
            <MainButton onClick={show}>Show answer</MainButton>
          </>
        )}
      </motion.article>
    </ReviewFrame>
  )
}
