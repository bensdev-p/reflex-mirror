import { Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MainButton, Screen, Title } from '../components/ui'
import { ankiApi, type AnkiSafety } from '../lib/api'
import { formatTime } from '../lib/clock'
import { loadProgress, navigate, saveSettings, useStore } from '../lib/store'
import { askForMicrophone, useVoice, voiceDetail } from '../lib/voice'

const steps = {
  goal: [25, 50, 75, 100, 125, 150, 200, 250, 300],
  ambientAfterSeconds: [30, 60, 120, 300, 600],
  sleepAfterMinutes: [5, 10, 15, 30, 60],
  cardZoom: [1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.6, 2.8, 3.2],
}

export function Settings() {
  const voiceState = useVoice((s) => s.state)
  const voiceModel = useVoice((s) => s.model)
  const settings = useStore((s) => s.settings)
  const online = useStore((s) => s.backendOnline)
  const live = settings.cards === 'anki'
  const seconds = settings.ambientAfterSeconds
  const [safety, setSafety] = useState<AnkiSafety | null>(null)

  useEffect(() => {
    if (!live) return
    ankiApi.safety().then(setSafety, () => setSafety(null))
  }, [live])

  const row = (key: keyof typeof steps, label: string, value: string) => {
    const options = steps[key]
    const lower = options.filter((n) => n < settings[key]).at(-1)
    const higher = options.find((n) => n > settings[key])
    return (
      <div className="flex items-center justify-between">
        <p>
          <span className="block text-[48px] leading-tight font-medium">{label}</span>
          <span className="mt-2 block text-[40px] leading-tight font-light text-muted tabular-nums">{value}</span>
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
      <div className="mt-12 flex flex-col gap-7">
        {row('goal', 'Morning goal', `${settings.goal} cards`)}
        {row('ambientAfterSeconds', 'Quiet screen after', seconds < 60 ? `${seconds} seconds` : `${seconds / 60} min`)}
        {row('sleepAfterMinutes', 'Screen off after', `${settings.sleepAfterMinutes} min`)}
        <Switch label="24-hour clock" on={settings.use24Hour} onChange={(use24Hour) => saveSettings({ use24Hour })} />
        <Switch
          label="Use my Anki cards"
          detail={!online ? 'Needs the backend running' : live && safety ? describeSafety(safety, settings.use24Hour) : undefined}
          disabled={!online}
          on={live}
          onChange={(on) => void saveSettings({ cards: on ? 'anki' : 'sample' }).then(loadProgress)}
        />
        <Switch
          label="Voice commands"
          detail={voiceDetail(online, settings.voice, voiceState, voiceModel)}
          disabled={!online}
          on={settings.voice}
          onChange={(on) => {
            void saveSettings({ voice: on })
            if (on) void askForMicrophone()
          }}
        />
        {live && (
          <>
            {row('cardZoom', 'Card text size', `${Math.round(settings.cardZoom * 100)}%`)}
            <Switch
              label="Mirror colors on cards"
              on={settings.cardColors === 'mirror'}
              onChange={(on) => saveSettings({ cardColors: on ? 'mirror' : 'deck' })}
            />
          </>
        )}
      </div>
      <div className="flex-1" />
      <MainButton className="mb-24" onClick={() => navigate('home')}>
        Done
      </MainButton>
    </Screen>
  )
}

function describeSafety({ backup, sync }: AnkiSafety, use24Hour: boolean) {
  const when = (iso: string) => {
    const date = new Date(iso)
    return date.toDateString() === new Date().toDateString()
      ? `at ${formatTime(date.getTime(), use24Hour)}`
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  const parts = [backup ? `Backed up ${when(backup)}` : 'No backup yet']
  if (sync?.state === 'synced') parts.push(`synced ${when(sync.at)}`)
  if (sync?.state === 'failed') parts.push('last sync failed')
  if (sync?.state === 'off') parts.push('sync is off')
  return parts.join(', ')
}

function Switch(props: { label: string; detail?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex min-h-28 items-center justify-between">
      <p>
        <span className="block text-[48px] leading-tight font-medium">{props.label}</span>
        {props.detail && <span className="mt-2 block text-[40px] leading-tight font-light text-muted">{props.detail}</span>}
      </p>
      <button
        role="switch"
        aria-checked={props.on}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.on)}
        className={`h-24 w-44 shrink-0 rounded-full p-3 transition-colors disabled:opacity-35 ${props.on ? 'bg-mint' : 'bg-white/20'}`}
      >
        <span className={`block size-18 rounded-full bg-paper transition-transform ${props.on ? 'translate-x-20' : ''}`} />
      </button>
    </div>
  )
}

function Step({ label, ...props }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button aria-label={label} className="flex size-28 items-center justify-center rounded-[32px] border-2 border-edge bg-glass disabled:opacity-35" {...props} />
  )
}
