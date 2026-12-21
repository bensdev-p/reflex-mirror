import { useEffect, useRef } from 'react'

/** Calls back once after a stretch with no keyboard, mouse or touch input. */
export function useIdle(ms: number, onIdle: () => void) {
  const latest = useRef(onIdle)
  useEffect(() => {
    latest.current = onIdle
  })
  useEffect(() => {
    let timer: number
    const restart = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => latest.current(), ms)
    }
    const events = ['keydown', 'pointerdown', 'pointermove', 'hashchange'] as const
    restart()
    for (const event of events) window.addEventListener(event, restart)
    return () => {
      window.clearTimeout(timer)
      for (const event of events) window.removeEventListener(event, restart)
    }
  }, [ms])
}
