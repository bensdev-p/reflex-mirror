import { CloudSun, Gamepad2, Layers, Play } from 'lucide-react'
import { motion } from 'motion/react'
import { MainButton, Screen } from '../components/ui'
import { formatDate, formatTime, useNow } from '../lib/clock'
import { useDecks, type DeckChoice } from '../lib/decks'
import { navigate, useStore } from '../lib/store'

export const MORNING_LIMIT = 25

/** A smaller deck has no limit, because Anki may bring some of its cards back. */
export const morning = (deck: DeckChoice) => (deck.due < MORNING_LIMIT ? {} : { limit: MORNING_LIMIT })

export function Home() {
  const now = useNow()
  const { settings, calendar, progress } = useStore()
  const weather = useStore((s) => (s.faults.weather ? null : s.weather))
  const { problem, first, unfinished, starting, begin } = useDecks()

  return (
    <Screen>
      <div className="mt-16 flex items-start justify-between">
        <div>
          <p className="text-[156px] leading-[0.85] font-light tracking-[-0.03em] tabular-nums">
            {formatTime(now, settings.use24Hour)}
          </p>
          <p className="mt-10 text-[46px] font-light">{formatDate(now)}</p>
        </div>
        {weather && (
          <p className="mt-3 flex items-center gap-6 text-[60px] leading-none font-light">
            <CloudSun size={76} strokeWidth={1.3} />
            {weather.temperature}°
          </p>
        )}
      </div>

      <div className="flex flex-1 items-center justify-center">
        {problem ? (
          <div className="text-center">
            <p className="text-6xl font-semibold text-balance">{problem.title}</p>
            <p className="mt-6 text-4xl leading-snug font-light text-balance text-muted">{problem.detail}</p>
          </div>
        ) : (
          <GoalRing completed={progress.completed} goal={settings.goal} />
        )}
      </div>

      {!problem && first && (
        <MainButton disabled={starting} onClick={() => (unfinished ? navigate('review/session') : begin(first, morning(first)))}>
          {!starting && <Play size={52} fill="currentColor" />}
          {starting ? 'Getting your cards' : unfinished ? `Resume, ${unfinished.done}${unfinished.total ? ` of ${unfinished.total}` : ' done'}` : 'Review Anki'}
        </MainButton>
      )}

      <div className="mt-12 grid grid-cols-2 divide-x-2 divide-edge">
        <Shortcut Icon={Layers} label="Practice" detail="Shoulder pain, 12 min" onClick={() => navigate('practice')} />
        <Shortcut Icon={Gamepad2} label="Daily games" detail="New differential" onClick={() => navigate('play')} />
      </div>
      <p className="mt-7 mb-[270px] h-12 text-center text-[36px] font-light">
        {calendar && `Next: ${calendar.title} at ${calendar.time}`}
      </p>
    </Screen>
  )
}

function Shortcut({ Icon, label, detail, onClick }: { Icon: typeof Layers; label: string; detail: string; onClick: () => void }) {
  return (
    <div className="px-3">
      <button onClick={onClick} className="flex w-full flex-col items-center rounded-3xl py-5">
        <Icon size={84} strokeWidth={1.3} />
        <span className="mt-5 text-[44px] font-medium">{label}</span>
        <span className="mt-1 text-[32px] font-light text-muted">{detail}</span>
      </button>
    </div>
  )
}

function GoalRing({ completed, goal }: { completed: number; goal: number }) {
  const reached = completed >= goal
  return (
    <div className="relative size-[430px]">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" fill="none" strokeWidth="6.5" strokeLinecap="round">
        <circle cx="50" cy="50" r="46" stroke="rgb(255 255 255 / 0.15)" />
        <motion.circle
          cx="50"
          cy="50"
          r="46"
          stroke={reached ? 'var(--color-gold)' : 'var(--color-mint)'}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.min(completed / goal, 1) }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-[76px] leading-none font-medium tabular-nums">
          {completed} / {goal}
        </p>
        <p className="mt-4 text-[40px] font-light">{reached ? 'Goal reached' : 'Morning goal'}</p>
      </div>
    </div>
  )
}
