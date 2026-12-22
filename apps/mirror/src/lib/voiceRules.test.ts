import { expect, test } from 'vitest'
import { actionFor, conversesOn, listensOn } from './voiceRules'

test('the microphone stays off outside reviews and visits', () => {
  for (const route of ['ambient', 'practice', 'practice/daniel', 'practice/feedback', 'play', 'settings']) expect(listensOn(route)).toBe(false)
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

test('talking to a patient can never rate a card', () => {
  expect(conversesOn('practice/room')).toBe(true)
  expect(conversesOn('review/session')).toBe(false)
  for (const command of ['good', 'again', 'easy', 'hard', 'show', 'undo', 'start', 'end', 'scroll'] as const) {
    expect(actionFor(command, 'practice/room')).toBeUndefined()
  }
  expect(actionFor('home', 'practice/room')).toBe('home')
})
