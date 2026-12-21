import { Pause, Play, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatCountdown } from '../lib/clock'
import type { Rating } from '../lib/session'
import { MainButton, QuietButton, Screen } from './ui'

export const ratingStyles: { rating: Rating; label: string; color: string }[] = [
  { rating: 'again', label: 'Again', color: 'bg-coral' },
  { rating: 'hard', label: 'Hard', color: 'bg-gold' },
  { rating: 'good', label: 'Good', color: 'bg-mint' },
  { rating: 'easy', label: 'Easy', color: 'bg-lavender' },
]

/** The parts every review shares: progress, time left, pause and undo. */
export function ReviewFrame(props: {
  label: string
  done: number
  total: number | null
  /** Time left in a timed session. */
  remainingMs: number | null
  limitMs: number | null
  paused: boolean
  canUndo: boolean
  onUndo: () => void
  onTogglePause: () => void
  children: ReactNode
}) {
  const { done, total, paused, remainingMs, limitMs } = props
  const share = limitMs !== null && remainingMs !== null ? 1 - remainingMs / limitMs : total ? done / total : 0
  return (
    <Screen>
      <div className="mt-20 flex items-baseline justify-between gap-10 text-[46px]">
        <p className="min-w-0 truncate">{props.label}</p>
        <p className="shrink-0 tabular-nums">
          {remainingMs !== null
            ? formatCountdown(remainingMs)
            : total !== null
              ? `${Math.min(done + 1, total)} / ${total}`
              : `${done} done`}
        </p>
      </div>
      <div className="mt-7 h-3.5 shrink-0 overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full bg-mint transition-[width] duration-500"
          style={{ width: `${Math.min(share, 1) * 100}%` }}
        />
      </div>
      <div className="flex min-h-0 flex-1 items-center">
        {paused ? (
          <div className="-mx-6 w-[calc(100%+3rem)] rounded-[56px] bg-glass p-16">
            <p className="mb-14 text-7xl font-semibold">Paused</p>
            <MainButton onClick={props.onTogglePause}>
              <Play size={48} fill="currentColor" />
              Resume
            </MainButton>
          </div>
        ) : (
          props.children
        )}
      </div>
      <div className="mb-24 grid shrink-0 grid-cols-2 gap-6">
        <QuietButton disabled={!props.canUndo || paused} className="disabled:opacity-40" onClick={props.onUndo}>
          <Undo2 size={42} /> Undo
        </QuietButton>
        <QuietButton disabled={paused} className="disabled:opacity-40" onClick={props.onTogglePause}>
          <Pause size={42} /> Pause
        </QuietButton>
      </div>
    </Screen>
  )
}
