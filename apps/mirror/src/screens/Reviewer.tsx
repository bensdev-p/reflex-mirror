import { Pause, Play, Undo2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { MainButton, QuietButton, Screen } from '../components/ui'
import { formatCountdown, useNow } from '../lib/clock'
import { useRemote, type Action } from '../lib/remote'
import { isFinished, isPaused, pause, resume, reveal, studied, type Rating } from '../lib/session'
import { navigate, rateCard, undoRating, updateSession, useStore } from '../lib/store'

const ratings: { rating: Rating; label: string; color: string }[] = [
  { rating: 'again', label: 'Again', color: 'bg-coral' },
  { rating: 'hard', label: 'Hard', color: 'bg-gold' },
  { rating: 'good', label: 'Good', color: 'bg-mint' },
  { rating: 'easy', label: 'Easy', color: 'bg-lavender' },
]

const remoteRatings: Partial<Record<Action, Rating>> = {
  left: 'again',
  down: 'hard',
  primary: 'good',
  right: 'easy',
}

/** A second press right after the answer appears is an accident, not a rating. */
const SETTLE_MS = 350

export function Reviewer() {
  const session = useStore((s) => s.session)
  const anki = useStore((s) => s.anki)
  const disconnected = useStore((s) => s.faults.anki || !s.anki)
  const now = useNow()
  const revealedAt = useRef(0)
  const active = session && !isFinished(session)

  useEffect(() => {
    if (!active) navigate('review')
    // Only checks when the screen opens. Finishing a session navigates by itself.
  }, [])

  // Leaving the screen pauses the clock, and coming back resumes it.
  useEffect(() => {
    updateSession((s) => (isFinished(s) ? s : resume(s, Date.now())))
    return () => updateSession((s) => (isFinished(s) ? s : pause(s, Date.now())))
  }, [])

  const show = () => {
    revealedAt.current = Date.now()
    updateSession(reveal)
  }
  const choose = (rating: Rating) => {
    if (Date.now() - revealedAt.current >= SETTLE_MS) rateCard(rating)
  }
  const togglePause = () => updateSession((s) => (isPaused(s) ? resume(s, Date.now()) : pause(s, Date.now())))

  useRemote((action) => {
    if (!active || disconnected || action === 'home') return false
    if (action === 'hold' || isPaused(session)) {
      togglePause()
      return true
    }
    if (action === 'undo') {
      undoRating()
      return true
    }
    if (!session.revealed) {
      if (action === 'primary') show()
      return true
    }
    const rating = remoteRatings[action]
    if (rating) choose(rating)
    return true
  })

  if (!active) return null

  if (disconnected) {
    return (
      <Screen>
        <div className="flex flex-1 flex-col justify-center gap-10 pb-40">
          <p className="text-7xl font-semibold">Anki disconnected</p>
          <p className="text-[44px] leading-snug font-light">Your place is saved. This session continues when Anki is back.</p>
          <QuietButton onClick={() => navigate('home')}>Go home</QuietButton>
        </div>
      </Screen>
    )
  }

  const card = session.queue[0]
  const deck = anki?.decks.find((d) => d.id === card.deck)?.name
  const paused = isPaused(session)
  const position = session.done + 1

  return (
    <Screen>
      <div className="mt-20 flex items-baseline justify-between text-[46px]">
        <p>
          {session.label}
          <span className="ml-12 tabular-nums">
            {position} / {session.total}
          </span>
        </p>
        {session.limitMs !== null && (
          <p className="font-light tabular-nums">{formatCountdown(session.limitMs - studied(session, Math.max(now, session.runningSince ?? 0)))}</p>
        )}
      </div>
      <div className="mt-7 h-3.5 overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full bg-mint transition-[width] duration-500"
          style={{ width: `${(session.done / session.total) * 100}%` }}
        />
      </div>

      <div className="flex flex-1 items-center">
        {paused ? (
          <div className="-mx-6 w-[calc(100%+3rem)] rounded-[56px] bg-glass p-16">
            <p className="mb-14 text-7xl font-semibold">Paused</p>
            <MainButton onClick={togglePause}>
              <Play size={48} fill="currentColor" />
              Resume
            </MainButton>
          </div>
        ) : (
          <motion.article
            key={`${card.id}-${session.log.length}`}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="-mx-6 w-[calc(100%+3rem)] rounded-[56px] bg-glass p-16"
          >
            <p className="text-[38px] font-medium text-lavender">{deck}</p>
            {session.revealed ? (
              <div aria-live="polite">
                <p className="mt-6 text-[44px] leading-tight font-light">{card.front}</p>
                <p className="mt-12 text-[80px] leading-[1.08] font-semibold tracking-tight text-mint">{card.back}</p>
                {card.highlight && <p className="mt-2 text-[116px] leading-none font-semibold text-mint">{card.highlight}</p>}
                {card.extra && (
                  <p className="mt-12 border-t-2 border-edge pt-10 text-[42px] leading-snug font-light">{card.extra}</p>
                )}
                <div className="mt-14 grid grid-cols-4 gap-5">
                  {ratings.map(({ rating, label, color }) => (
                    <button
                      key={rating}
                      onClick={() => choose(rating)}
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
        )}
      </div>

      <div className="mb-24 grid grid-cols-2 gap-6">
        <QuietButton disabled={session.log.length === 0 || paused} className="disabled:opacity-40" onClick={undoRating}>
          <Undo2 size={42} /> Undo
        </QuietButton>
        <QuietButton disabled={paused} className="disabled:opacity-40" onClick={togglePause}>
          <Pause size={42} /> Pause
        </QuietButton>
      </div>
    </Screen>
  )
}
