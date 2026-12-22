import shoulder from '@content/stations/shoulder.json'
import daniel from '@content/cases/daniel.json'
import martin from '@content/cases/martin.json'

export type Side = 'left' | 'right'
export type Mood = 'neutral' | 'worried' | 'sad' | 'relieved'

export const MOVEMENTS = [
  'shoulder_flexion',
  'shoulder_abduction',
  'shoulder_extension',
  'shoulder_adduction',
  'external_rotation',
  'internal_rotation',
  'elbow_flexion',
  'elbow_extension',
] as const
export type Movement = (typeof MOVEMENTS)[number]

/** Where a movement hurts, in degrees. Pain eases to `after` past `to`, or stays when `after` is left out. */
export interface Pain {
  from: number
  to: number
  after?: number
}
/** What the exam finds on one arm. What it leaves out is normal. */
export interface Finding {
  range?: number
  pain?: Pain
  /** How far the shoulder hikes up when it hurts, in degrees. */
  hike?: number
}

/** One patient. Everything that makes them different is in their file in `content/cases`. */
export interface Station {
  id: string
  patient: { name: string; age: number }
  sore: Side
  /** Their own colors for hair and clothes. */
  look: Record<string, string>
  title: string
  type: string
  task: string
  minutes: number
  review: string
  diagnosis: string
  /** The id of the right choice in `diagnoses`. */
  answer: string
  teaching: string
  movements: Record<Movement, { range: number }>
  findings: Record<Side, Partial<Record<Movement, Finding>>>
  /** What they answer to each topic, as a line and a face. */
  history: Record<string, { line: string; mood: string }>
  lines: Record<string, string>
}

export const stations = [daniel, martin] as unknown as Station[]
export const { diagnoses, rubric } = shoulder

export const stationById = (id: string) => stations.find((s) => s.id === id) ?? stations[0]

/** What a request to move the arms asks for. `until_pain` stops as soon as it hurts. */
export interface ExamRequest {
  action: Movement
  side: Side | 'bilateral'
  requestedRange: 'maximum' | 'until_pain' | number
}

/** What an exam counts as on the checklist. Both arms doing the same lift is a comparison. */
export function examined(done: string[], { action, side }: ExamRequest) {
  const sides = side === 'bilateral' ? ['left', 'right'] : [side]
  const all = new Set([...done, action, ...sides.map((s) => `${action}:${s}`)])
  const compared = ['shoulder_flexion', 'shoulder_abduction'].some((lift) => all.has(`${lift}:left`) && all.has(`${lift}:right`))
  if (compared) all.add('compare')
  return [...all]
}

/** The line that sums up a movement, for when the 3D patient isn't there to act it out. */
export function outcome(station: Station, { action, side, requestedRange }: ExamRequest) {
  const pain = side === 'bilateral' || side === station.sore ? station.findings[station.sore][action]?.pain : undefined
  if (!pain || (typeof requestedRange === 'number' && requestedRange <= pain.from)) return 'painless'
  if (requestedRange === 'until_pain') return 'stopped'
  return 'arc' in station.lines ? 'arc' : 'limit'
}
