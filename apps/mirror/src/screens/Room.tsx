import { Clock, Mic, MicOff } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { Logo } from '../components/Logo'
import { QuietButton } from '../components/ui'
import { voiceProblems } from '../components/VoiceStatus'
import { formatCountdown, useNow } from '../lib/clock'
import type { Movement } from '../lib/stations'
import { navigate, useStation, useStore } from '../lib/store'
import { useVisit } from '../lib/visit'
import { useVoice } from '../lib/voice'

// Loaded only here, so the 3D code never slows down or breaks the rest of the mirror.
const PatientScene = lazy(() => import('../patient/PatientScene'))

/** Questions to pick with the remote. Everything here can also be said in other words. */
const questions = {
  Pain: [
    ['introduction', 'Introduce yourself'],
    ['opening', 'What brings you in?'],
    ['location', 'Where does it hurt?'],
    ['onset', 'How did it start?'],
    ['duration', 'How long has it been?'],
    ['aggravating', 'What makes it worse?'],
    ['relieving', 'What helps?'],
    ['severity', 'How bad is it?'],
  ],
  Symptoms: [
    ['quality', 'What does it feel like?'],
    ['radiation', 'Does it spread?'],
    ['night', 'Does it wake you?'],
    ['stiffness', 'Is it stiff?'],
    ['numbness', 'Any numbness?'],
    ['weakness', 'Any weakness?'],
    ['injury', 'Did you injure it?'],
    ['neck', 'Any neck pain?'],
  ],
  Background: [
    ['before', 'Had this before?'],
    ['daily', 'What is hard to do?'],
    ['conditions', 'Other conditions?'],
    ['medicines', 'Any medicines?'],
    ['allergies', 'Any allergies?'],
    ['work', 'What is your work?'],
    ['systemic', 'Fever or weight loss?'],
    ['concerns', 'What worries you?'],
  ],
} as const

const movements: [Movement, string][] = [
  ['shoulder_flexion', 'Arms forward and up'],
  ['shoulder_abduction', 'Arms out and up'],
  ['shoulder_extension', 'Arms backward'],
  ['shoulder_adduction', 'Arms across the body'],
  ['external_rotation', 'Turn arms outward'],
  ['internal_rotation', 'Turn arms inward'],
  ['elbow_flexion', 'Bend the elbows'],
  ['elbow_extension', 'Straighten the elbows'],
]

const tabs = [...(Object.keys(questions) as (keyof typeof questions)[]), 'Examine'] as const

export function Room() {
  const station = useStation()
  const asked = useStore((s) => s.asked)
  const crash = useStore((s) => s.faults.patient)
  const [startedAt] = useState(() => Date.now())
  const now = useNow()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Pain')
  const { line, hint, speaking, enter, ask, examine } = useVisit(station)
  const left = station.minutes * 60_000 - (now - startedAt)

  useEffect(() => {
    if (left <= 0) navigate('practice/diagnosis')
  }, [left])

  const choices =
    tab === 'Examine'
      ? movements.map(([action, label]) => ({
          id: action as string,
          label,
          choose: () => examine({ action, side: 'bilateral', requestedRange: 'maximum' }),
        }))
      : questions[tab].map(([topic, label]) => ({ id: topic as string, label, choose: () => ask(topic) }))

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between px-24 pt-24 pb-10">
        <Logo />
        <p className="flex items-center gap-4 rounded-full border-2 border-edge bg-glass px-8 py-4 text-[42px] tabular-nums">
          <Clock size={40} />
          {formatCountdown(left)}
        </p>
      </header>
      <div className="relative h-[900px] w-full shrink-0 bg-[#2a2622]">
        <ErrorBoundary key={String(crash)} fallback={<PatientUnavailable />}>
          {crash ? (
            <Crash />
          ) : (
            <Suspense>
              <PatientScene station={station} onRoom={enter} />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
      <div className="flex flex-1 flex-col px-16 pt-6 pb-14">
        <p
          aria-live="polite"
          className={`flex h-28 items-center justify-center text-center text-[44px] leading-tight text-balance ${hint || !line ? 'text-muted' : ''}`}
        >
          {hint || line || 'Introduce yourself to begin'}
        </p>
        <div className="mt-4 grid grid-cols-4" role="group" aria-label="Kinds of questions">
          {tabs.map((name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
              className={`border-b-4 pt-3 pb-5 text-[34px] leading-none ${tab === name ? 'border-lavender font-semibold' : 'border-edge text-muted'}`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4">
          {choices.map(({ id, label, choose }, i) => (
            <button
              key={i}
              data-autofocus={i === 0 || undefined}
              onClick={choose}
              className={`rounded-[26px] border-2 px-4 py-5 text-[34px] leading-none ${asked.includes(id) ? 'border-transparent text-muted' : 'border-edge bg-glass'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-auto flex items-center justify-between">
          <Listening name={station.patient.name} speaking={speaking} />
          <QuietButton className="py-6 text-[34px]" onClick={() => navigate('practice/diagnosis')}>
            End station
          </QuietButton>
        </div>
      </div>
    </div>
  )
}

/** Says whether the student can speak now. */
function Listening({ name, speaking }: { name: string; speaking: boolean }) {
  const wanted = useStore((s) => s.settings.voice && s.backendOnline)
  const state = useVoice((s) => s.state)
  const silent = useVoice((s) => s.silent)
  const problem = !wanted
    ? 'Turn on voice in Settings to talk'
    : (voiceProblems[state] ?? (silent && !speaking ? 'No sound' : null))
  const open = !problem && state === 'listening' && !speaking
  return (
    <p role="status" className={`flex items-center gap-4 text-[32px] ${open ? 'text-mint' : 'text-muted'}`}>
      {open ? <Mic size={36} /> : <MicOff size={36} />}
      {problem ?? (speaking ? `${name} is talking` : open ? 'Listening' : 'Getting ready to listen')}
    </p>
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
