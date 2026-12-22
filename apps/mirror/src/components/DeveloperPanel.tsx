import { navigate, useStore, type Fault } from '../lib/store'
import { useVoice } from '../lib/voice'

const jumps = [
  ['Ambient', 'ambient'],
  ['Today', 'home'],
  ['Review', 'review'],
  ['Practice', 'practice'],
  ['Station', 'practice/shoulder-pain'],
  ['Room', 'practice/room'],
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
          <span className={online ? 'text-mint' : 'text-gold'}>{online ? 'Backend connected' : 'Backend not running'}</span>
          . {live ? 'Cards come from Anki. The rest is made up.' : 'All data is made up.'}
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

/** Shows what was heard, to tell a missed word from a wrong one. Nothing here is kept. */
function VoiceTest() {
  const { state, heard } = useVoice()
  if (state === 'off') return null
  return (
    <section>
      <h2>Last thing heard</h2>
      {heard ? (
        <p>
          “{heard.text}” <span className={heard.command ? 'text-mint' : 'text-muted'}>{heard.command ? 'done' : 'ignored'}</span>
        </p>
      ) : (
        <p className="text-muted">Nothing yet</p>
      )}
    </section>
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
