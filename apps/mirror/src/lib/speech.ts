import { useEffect, useRef } from 'react'

/** Returns true when the words were used. `spoken` is false for text typed on the laptop. */
type Listener = (text: string, spoken: boolean) => boolean

let listener: Listener | null = null

/** Passes on everything the student says while the component is on screen. */
export function useSpeech(handler: Listener) {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const entry: Listener = (text, spoken) => latest.current(text, spoken)
    listener = entry
    return () => {
      if (listener === entry) listener = null
    }
  }, [])
}

export const hearSpeech: Listener = (text, spoken) => listener?.(text, spoken) ?? false
