import { useEffect, useRef } from 'react'
import type { Rating } from './session'

/** What the buttons on a remote do. Their meaning depends on the screen. */
export type Button = 'primary' | 'hold' | 'left' | 'right' | 'up' | 'down' | 'undo' | 'home'

/** Spoken commands name exactly what they do, so "show answer" can never turn into Good. */
export type Spoken = Rating | 'show' | 'pause' | 'resume' | 'start' | 'end'

/** Everything the mirror can be told to do. */
export type Action = Button | Spoken

/** Returns true when the action was used up, so nothing else handles it. `at` is when it was pressed or said. */
export type Handler = (action: Action, at: number) => boolean

const KEYS: Record<string, Button> = {
  ' ': 'primary',
  Enter: 'primary',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Backspace: 'undo',
  h: 'home',
  Escape: 'home',
}

export const HOLD_MS = 650

const handlers: Handler[] = []

/** Returns false when nothing on screen had a use for the action. */
export function dispatch(action: Action, at = Date.now()) {
  // The newest screen gets the first chance.
  for (const handler of [...handlers].reverse()) if (handler(action, at)) return true
  return false
}

/**
 * Registers a handler while the component is on screen. The app passes `fallback` because
 * effects run child first, so without it the app would outrank the first screen.
 */
export function useRemote(handler: Handler, fallback = false) {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const entry: Handler = (action, at) => latest.current(action, at)
    if (fallback) handlers.unshift(entry)
    else handlers.push(entry)
    return () => {
      handlers.splice(handlers.indexOf(entry), 1)
    }
  }, [fallback])
}

/** Turns key presses into actions. The primary button acts on release so that it can also be held. */
export function listenToKeyboard() {
  let holdTimer: number | undefined
  let held = false

  const actionFor = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return undefined
    if ((event.target as HTMLElement).closest?.('[data-developer-panel]')) return undefined
    return KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]
  }
  const down = (event: KeyboardEvent) => {
    const action = actionFor(event)
    if (!action) return
    event.preventDefault()
    document.documentElement.dataset.remote = ''
    if (event.repeat) return
    if (action !== 'primary') return dispatch(action)
    held = false
    window.clearTimeout(holdTimer)
    holdTimer = window.setTimeout(() => {
      held = true
      dispatch('hold')
    }, HOLD_MS)
  }
  const up = (event: KeyboardEvent) => {
    if (actionFor(event) !== 'primary') return
    event.preventDefault()
    if (holdTimer === undefined) return
    window.clearTimeout(holdTimer)
    holdTimer = undefined
    if (!held) dispatch('primary')
  }

  const pointer = () => delete document.documentElement.dataset.remote

  window.addEventListener('keydown', down)
  window.addEventListener('pointerdown', pointer)
  window.addEventListener('keyup', up)
  return () => {
    window.clearTimeout(holdTimer)
    window.removeEventListener('keydown', down)
    window.removeEventListener('pointerdown', pointer)
    window.removeEventListener('keyup', up)
  }
}

/** Moves focus to the nearest button in a direction, the way a TV remote does. */
export function moveFocus(direction: 'left' | 'right' | 'up' | 'down') {
  const buttons = [...document.querySelectorAll<HTMLElement>('[data-stage] button:not(:disabled)')]
  const current = document.activeElement as HTMLElement | null
  if (!current || !buttons.includes(current)) {
    const first = document.querySelector<HTMLElement>('[data-stage] [data-autofocus]') ?? buttons[0]
    first?.focus()
    return
  }
  const from = current.getBoundingClientRect()
  const vertical = direction === 'up' || direction === 'down'
  const sign = direction === 'right' || direction === 'down' ? 1 : -1
  let best: HTMLElement | undefined
  let bestScore = Infinity
  for (const button of buttons) {
    if (button === current) continue
    const to = button.getBoundingClientRect()
    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)
    const forward = (vertical ? dy : dx) * sign
    const sideways = Math.abs(vertical ? dx : dy)
    if (forward < 4) continue
    // Left and right stay within the same row.
    if (!vertical && sideways > from.height / 2) continue
    const score = forward + sideways * 0.5
    if (score < bestScore) {
      best = button
      bestScore = score
    }
  }
  best?.focus()
}
