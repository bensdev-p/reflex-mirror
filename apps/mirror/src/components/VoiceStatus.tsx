import { Mic, MicOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useVoice } from '../lib/voice'
import type { Command } from '../lib/voiceRules'
import { ratingStyles } from './ReviewFrame'

const SHOWN_MS = 1800

const said: Record<Command, string> = {
  show: 'Show answer',
  again: 'Again',
  hard: 'Hard',
  good: 'Good',
  easy: 'Easy',
  undo: 'Undo',
  pause: 'Pause',
  resume: 'Resume',
  start: 'Start',
  end: 'End session',
  home: 'Home',
  scroll: 'Scroll',
}

const problems = { blocked: 'Microphone blocked', noMicrophone: 'No microphone', stopped: 'Voice stopped' }

/** Always on screen while the microphone is open. It repeats each command, so a mistake is easy to see. */
export function VoiceStatus() {
  const state = useVoice((s) => s.state)
  const heard = useVoice((s) => s.heard)
  const silent = useVoice((s) => s.silent)
  const [recent, setRecent] = useState(false)

  useEffect(() => {
    if (!heard?.command) return
    setRecent(true)
    const timer = window.setTimeout(() => setRecent(false), SHOWN_MS)
    return () => window.clearTimeout(timer)
  }, [heard])

  if (state === 'off') return null
  const command = recent ? heard?.command : null
  const color = command && (ratingStyles.find((r) => r.rating === command)?.color ?? 'bg-paper')
  const problem = state in problems ? problems[state as keyof typeof problems] : silent ? 'No sound' : null
  return (
    <p
      role="status"
      className={`absolute top-24 right-24 z-30 flex h-20 items-center gap-4 rounded-full px-8 text-[36px] leading-none ${color ? `${color} font-semibold text-ink` : 'bg-glass text-muted'}`}
    >
      {problem ? <MicOff size={38} /> : <Mic size={38} />}
      {problem ?? (command ? said[command] : state === 'starting' ? 'Starting' : 'Listening')}
    </p>
  )
}
