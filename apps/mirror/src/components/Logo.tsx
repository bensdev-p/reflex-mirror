import { useRef } from 'react'
import { HOLD_MS } from '../lib/remote'
import { navigate } from '../lib/store'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 104 86" className={className} fill="none" stroke="currentColor" strokeWidth="13" strokeLinejoin="round">
      <path d="M2 9h20a20 20 0 0 1 0 40h-8l30 32" />
      <path d="M56 9h20a20 20 0 0 1 0 40h-8l30 32" />
    </svg>
  )
}

/** Tap to go home. Press and hold to open settings. */
export function Logo() {
  const timer = useRef<number>(undefined)
  const held = useRef(false)
  return (
    <button
      aria-label="Reflex home. Hold for settings."
      className="flex items-center gap-6 rounded-2xl"
      onPointerDown={() => {
        held.current = false
        timer.current = window.setTimeout(() => {
          held.current = true
          navigate('settings')
        }, HOLD_MS)
      }}
      onPointerUp={() => window.clearTimeout(timer.current)}
      onPointerLeave={() => window.clearTimeout(timer.current)}
      onClick={() => {
        if (!held.current) navigate('home')
      }}
    >
      <LogoMark className="h-14 text-mint" />
      <span className="text-[60px] leading-none font-medium tracking-tight">reflex</span>
    </button>
  )
}
