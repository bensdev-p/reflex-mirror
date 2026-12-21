import { Clock, MicOff } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { Logo } from '../components/Logo'
import { QuietButton } from '../components/ui'
import { formatCountdown, useNow } from '../lib/clock'
import { askQuestion, navigate, useStore } from '../lib/store'
import type { Mood, Pose } from '../patient/PatientScene'
import station from '@content/cases/shoulder-pain.json'

// Loaded only here, so the 3D code never slows down or breaks the rest of the mirror.
const PatientScene = lazy(() => import('../patient/PatientScene'))

const readingTime = (text: string) => 900 + text.length * 55

export function Room() {
  const asked = useStore((s) => s.asked)
  const crash = useStore((s) => s.faults.patient)
  const [startedAt] = useState(() => Date.now())
  const now = useNow()
  const [current, setCurrent] = useState<(typeof station.questions)[number] | null>(null)
  const [speaking, setSpeaking] = useState(true)
  const line = current?.reply ?? station.opening
  const left = station.minutes * 60_000 - (now - startedAt)

  useEffect(() => {
    if (left <= 0) navigate('practice/feedback')
  }, [left])

  useEffect(() => {
    setSpeaking(true)
    const timer = window.setTimeout(() => setSpeaking(false), readingTime(line))
    return () => window.clearTimeout(timer)
  }, [line])

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between px-24 pt-24 pb-14">
        <Logo />
        <p className="flex items-center gap-4 rounded-full border-2 border-edge bg-glass px-8 py-4 text-[42px] tabular-nums">
          <Clock size={40} />
          {formatCountdown(left)}
        </p>
      </header>
      <div className="h-[940px] w-full bg-[#2a2622]">
        <ErrorBoundary key={String(crash)} fallback={<PatientUnavailable />}>
          {crash ? (
            <Crash />
          ) : (
            <Suspense fallback={<p className="flex h-full items-center justify-center text-4xl text-muted">The patient is coming in</p>}>
              <PatientScene pose={(current?.pose ?? 'sit') as Pose} mood={(current?.mood ?? 'neutral') as Mood} speaking={speaking} />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
      <div className="flex flex-1 flex-col px-16 pt-8 pb-14">
        <p aria-live="polite" className="flex min-h-32 items-center justify-center text-center text-[46px] leading-tight text-balance">
          {line}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-4">
          {station.questions.map((question, i) => (
            <button
              key={question.id}
              data-autofocus={i === 0 || undefined}
              onClick={() => {
                setCurrent(question)
                askQuestion(question.id)
              }}
              className={`rounded-[26px] border-2 px-4 py-6 text-[34px] leading-none ${asked.includes(question.id) ? 'border-transparent text-muted' : 'border-edge bg-glass'}`}
            >
              {question.ask}
            </button>
          ))}
        </div>
        <div className="mt-auto flex items-center justify-between">
          <p className="flex items-center gap-4 text-[32px] text-muted">
            <MicOff size={36} />
            Voice comes later
          </p>
          <QuietButton className="py-6 text-[34px]" onClick={() => navigate('practice/feedback')}>
            End station
          </QuietButton>
        </div>
      </div>
    </div>
  )
}

function Crash(): never {
  throw new Error('Patient failure switched on from the developer panel')
}

function PatientUnavailable() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 px-24 text-center">
      <p className="text-6xl font-semibold">The patient view isn't available</p>
      <p className="text-[40px] font-light text-muted">You can still ask questions and read the answers.</p>
    </div>
  )
}
