import { expect, test } from 'vitest'
import { diagnoses, examined, MOVEMENTS, outcome, rubric, stations, type ExamRequest } from './stations'

const move = (action: ExamRequest['action'], side: ExamRequest['side']): ExamRequest => ({
  action,
  side,
  requestedRange: 'maximum',
})

test.each(stations.map((s) => [s.id, s] as const))('%s has a line for every answer and movement', (_, station) => {
  for (const { line } of Object.values(station.history)) expect(station.lines[line]).toBeTruthy()
  for (const action of MOVEMENTS) {
    for (const side of ['left', 'right', 'bilateral'] as const)
      expect(station.lines[outcome(station, move(action, side))]).toBeTruthy()
  }
  expect(diagnoses.map((d) => d.id)).toContain(station.answer)
})

test('every checklist item can be done at every station', () => {
  for (const station of stations) {
    const possible = [...Object.keys(station.history), ...MOVEMENTS.flatMap((action) => examined([], move(action, 'bilateral')))]
    for (const item of rubric)
      expect(
        item.any.some((id) => possible.includes(id)),
        item.done,
      ).toBe(true)
  }
})

test('sides are compared once both arms have made the same movement', () => {
  const right = examined([], move('shoulder_flexion', 'right'))
  expect(right).not.toContain('compare')
  expect(examined(right, move('external_rotation', 'left'))).not.toContain('compare')
  expect(examined(right, move('shoulder_flexion', 'left'))).toContain('compare')
})
