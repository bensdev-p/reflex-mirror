import type { Action } from './remote'

/** What the backend can hear. Keep in step with `voice_commands.py`. */
export type Command =
  | 'show'
  | 'again'
  | 'hard'
  | 'good'
  | 'easy'
  | 'undo'
  | 'pause'
  | 'resume'
  | 'start'
  | 'end'
  | 'home'
  | 'scroll'

const START = { start: 'start', resume: 'start' } as const
const HOME = { home: 'home' } as const

/** The microphone is open only on these screens, and each one obeys only its own commands. */
const commands: Record<string, Partial<Record<Command, Action>>> = {
  home: START,
  review: { ...START, ...HOME },
  'review/session': {
    ...HOME,
    show: 'show',
    again: 'again',
    hard: 'hard',
    good: 'good',
    easy: 'easy',
    undo: 'undo',
    pause: 'pause',
    resume: 'resume',
    start: 'resume',
    end: 'end',
    scroll: 'up',
  },
  'review/complete': HOME,
  'practice/room': HOME,
}

/** Here whole sentences go to the patient, instead of only commands. */
export const conversesOn = (route: string) => route === 'practice/room'

export const listensOn = (route: string) => route in commands

export const actionFor = (command: Command, route: string): Action | undefined => commands[route]?.[command]
