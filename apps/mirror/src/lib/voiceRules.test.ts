import { expect, test } from 'vitest'
import { actionFor, listensOn } from './voiceRules'

test('the microphone stays off outside reviews', () => {
  for (const route of ['ambient', 'practice', 'practice/room', 'play', 'settings']) expect(listensOn(route)).toBe(false)
})

test('ratings and undo only work inside a review', () => {
  for (const command of ['good', 'again', 'undo', 'end'] as const) {
    expect(actionFor(command, 'review/session')).toBe(command)
    expect(actionFor(command, 'home')).toBeUndefined()
    expect(actionFor(command, 'review/complete')).toBeUndefined()
  }
})

test('show answer can never be taken as Good', () => {
  expect(actionFor('show', 'review/session')).toBe('show')
})
