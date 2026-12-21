import { Minus, Plus } from 'lucide-react'
import { MainButton, Screen, Title } from '../components/ui'
import { navigate, saveSettings, useStore } from '../lib/store'

const steps = {
  goal: [25, 50, 75, 100, 125, 150, 200, 250, 300],
  ambientAfterSeconds: [30, 60, 120, 300, 600],
  sleepAfterMinutes: [5, 10, 15, 30, 60],
}

export function Settings() {
  const settings = useStore((s) => s.settings)
  const seconds = settings.ambientAfterSeconds

  const row = (key: keyof typeof steps, label: string, value: string) => {
    const options = steps[key]
    const lower = options.filter((n) => n < settings[key]).at(-1)
    const higher = options.find((n) => n > settings[key])
    return (
      <div className="flex items-center justify-between">
        <p>
          <span className="block text-[48px] font-medium">{label}</span>
          <span className="mt-2 block text-[40px] font-light text-muted tabular-nums">{value}</span>
        </p>
        <div className="flex gap-5">
          <Step label={`Lower ${label}`} onClick={() => lower !== undefined && saveSettings({ [key]: lower })} disabled={lower === undefined}>
            <Minus size={52} />
          </Step>
          <Step label={`Raise ${label}`} onClick={() => higher !== undefined && saveSettings({ [key]: higher })} disabled={higher === undefined}>
            <Plus size={52} />
          </Step>
        </div>
      </div>
    )
  }

  return (
    <Screen>
      <Title>Settings</Title>
      <div className="mt-20 flex flex-col gap-16">
        {row('goal', 'Morning goal', `${settings.goal} cards`)}
        {row('ambientAfterSeconds', 'Quiet screen after', seconds < 60 ? `${seconds} seconds` : `${seconds / 60} min`)}
        {row('sleepAfterMinutes', 'Screen off after', `${settings.sleepAfterMinutes} min`)}
        <div className="flex items-center justify-between">
          <p className="text-[48px] font-medium">24-hour clock</p>
          <button
            role="switch"
            aria-checked={settings.use24Hour}
            aria-label="24-hour clock"
            onClick={() => saveSettings({ use24Hour: !settings.use24Hour })}
            className={`h-24 w-44 rounded-full p-3 transition-colors ${settings.use24Hour ? 'bg-mint' : 'bg-white/20'}`}
          >
            <span className={`block size-18 rounded-full bg-paper transition-transform ${settings.use24Hour ? 'translate-x-20' : ''}`} />
          </button>
        </div>
      </div>
      <div className="flex-1" />
      <MainButton className="mb-24" onClick={() => navigate('home')}>
        Done
      </MainButton>
    </Screen>
  )
}

function Step({ label, ...props }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button aria-label={label} className="flex size-28 items-center justify-center rounded-[32px] border-2 border-edge bg-glass disabled:opacity-35" {...props} />
  )
}
