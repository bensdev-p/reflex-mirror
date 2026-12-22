import { useEffect, useState } from 'react'
import { hearSpeech } from '../lib/speech'
import { navigate, useStore, type Fault } from '../lib/store'
import { chooseMicrophone, useVoice, voiceDetail } from '../lib/voice'

const jumps = [
  ['Ambient', 'ambient'],
  ['Today', 'home'],
  ['Review', 'review'],
  ['Practice', 'practice'],
  ['Station', 'practice/daniel'],
  ['Room', 'practice/room'],
  ['Diagnosis', 'practice/diagnosis'],
  ['Feedback', 'practice/feedback'],
  ['Play', 'play'],
  ['Settings', 'settings'],
]

const keys = [
  ['Space or Enter', 'Select, show answer, Good'],
  ['Left', 'Again'],
  ['Down', 'Hard'],
  ['Right', 'Easy'],
  ['Up', 'Scroll a long card'],
  ['Backspace', 'Undo or go back'],
  ['Hold Space', 'Pause, or open settings'],
  ['H or Esc', 'Home'],
]

const faultLabels: Record<Fault, string> = {
  weather: 'Turn off the weather',
  anki: 'Turn off Anki',
  patient: 'Crash the patient view',
}

/** Laptop-only tools. The mirror itself never shows this. */
export function DeveloperPanel({ actualSize, onToggleSize }: { actualSize: boolean; onToggleSize: () => void }) {
  const route = useStore((s) => s.route)
  const faults = useStore((s) => s.faults)
  const roomPreview = useStore((s) => s.roomPreview)
  const live = useStore((s) => s.settings.cards === 'anki')
  const online = useStore((s) => s.backendOnline)
  return (
    <aside
      data-developer-panel
      className="flex w-80 shrink-0 flex-col gap-5 overflow-y-auto rounded-2xl bg-[#1b1815] p-5 text-sm [&_h2]:mb-2 [&_h2]:text-muted"
    >
      <div>
        <p className="text-lg font-semibold">Laptop preview</p>
        <p className="mt-1 text-muted">
          <span className={online ? 'text-mint' : 'text-gold'}>{online ? 'Backend connected' : 'Backend not running'}</span>.{' '}
          {live ? 'Cards come from Anki. The rest is made up.' : 'All data is made up.'}
        </p>
      </div>
      <section>
        <h2>Jump to a screen</h2>
        <div className="flex flex-wrap gap-2">
          {jumps.map(([label, target]) => (
            <button
              key={target}
              onClick={() => navigate(target)}
              className={`rounded-lg px-3 py-1.5 ${route === target ? 'bg-mint text-ink' : 'bg-white/10'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      {route === 'practice/room' && <TypeToPatient />}
      <VoiceTest />
      <section>
        <h2>Remote control keys</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {keys.map(([key, meaning]) => (
            <div key={key} className="contents">
              <dt className="font-medium">{key}</dt>
              <dd className="text-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="flex flex-col gap-2">
        <h2>View</h2>
        <Check label="Room reflection" checked={roomPreview} onChange={() => useStore.setState({ roomPreview: !roomPreview })} />
        <Check label="Actual size, 1080 x 1920" checked={actualSize} onChange={onToggleSize} />
      </section>
      <section className="flex flex-col gap-2">
        <h2>Test a failure</h2>
        {(Object.keys(faultLabels) as Fault[]).map((fault) => (
          <Check
            key={fault}
            label={faultLabels[fault]}
            checked={faults[fault]}
            onChange={() => useStore.setState({ faults: { ...faults, [fault]: !faults[fault] } })}
          />
        ))}
      </section>
    </aside>
  )
}

/** Typing goes the same way as speech, for a laptop without a microphone. */
function TypeToPatient() {
  const [text, setText] = useState('')
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) hearSpeech(text, false)
        setText('')
      }}
    >
      <h2>Type to the patient</h2>
      <input
        aria-label="Type to the patient"
        placeholder="Now raise your left arm"
        className="w-full rounded-lg bg-[#35302b] px-3 py-1.5"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  )
}

/** Shows whether sound arrives and what was made of it, to find out why a word was missed. Nothing is kept. */
function VoiceTest() {
  const on = useStore((s) => s.settings.voice)
  const online = useStore((s) => s.backendOnline)
  const { state, heard, model, microphone, chosen, level, silent } = useVoice()
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    // Names are hidden until a microphone has been opened once.
    if (!microphone) return
    void navigator.mediaDevices.enumerateDevices().then((all) => setInputs(all.filter((d) => d.kind === 'audioinput')))
  }, [microphone])

  if (!on) return null
  return (
    <section className="flex flex-col gap-2">
      <h2>Voice</h2>
      {state === 'off' || !microphone ? (
        <p className="text-muted">
          {model?.state === 'ready' && state === 'off'
            ? 'The microphone is off on this screen'
            : voiceDetail(online, on, state, model)}
        </p>
      ) : (
        <>
          <select
            aria-label="Microphone"
            className="w-full rounded-lg bg-[#35302b] px-2 py-1.5"
            value={
              inputs.some((d) => d.deviceId === chosen) ? chosen : (inputs.find((d) => d.label === microphone)?.deviceId ?? '')
            }
            onChange={(event) => chooseMicrophone(event.target.value)}
          >
            {inputs.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
          <div
            className="h-2 overflow-hidden rounded-full bg-white/15"
            role="meter"
            aria-label="Sound level"
            aria-valuenow={Math.round(level * 100)}
          >
            <div className="h-full rounded-full bg-mint" style={{ width: `${Math.min(Math.sqrt(level) * 100, 100)}%` }} />
          </div>
          {silent && (
            <p className="text-gold">
              No sound at all from this microphone. Choose another one above, or check that it isn't muted.
            </p>
          )}
          <p className="text-muted">{heard ? <Heard {...heard} /> : 'Nothing heard yet'}</p>
        </>
      )}
    </section>
  )
}

function Heard({
  text,
  command,
  answered,
  ignored,
}: {
  text: string
  command: string | null
  answered?: boolean
  ignored?: 'long' | 'noise'
}) {
  if (ignored === 'long') return 'Ignored talk or noise that went on too long'
  if (ignored === 'noise') return 'Heard a sound, but no words'
  return (
    <>
      Heard “{text}”,{' '}
      <span className={command || answered ? 'text-mint' : ''}>{command ? 'done' : answered ? 'answered' : 'ignored'}</span>
    </>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-4 accent-mint" checked={checked} onChange={onChange} />
      {label}
    </label>
  )
}
