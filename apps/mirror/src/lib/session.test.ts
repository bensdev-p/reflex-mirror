import { describe, expect, it } from 'vitest'
import * as session from './session'

const cards = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, deck: 'x', front: id, back: id }))
const start = (options = {}) => session.startSession('Test', cards, 0, options)
const answer = (s: session.Session, rating: session.Rating, now = 0) =>
  session.rate(session.reveal(s), rating, now, `${s.log.length}`)

describe('review session', () => {
  it('ignores a rating before the answer is shown', () => {
    const s = start()
    expect(session.rate(s, 'good', 0, 'x')).toBe(s)
  })

  it('finishes when every card is rated', () => {
    let s = start({ limit: 2 })
    s = answer(answer(s, 'good'), 'easy', 4000)
    expect(session.isFinished(s)).toBe(true)
    expect(s.done).toBe(2)
    expect(session.studied(s, 99_000)).toBe(4000)
  })

  it('brings an Again card back three cards later without counting it', () => {
    const s = answer(start(), 'again')
    expect(s.queue.map((c) => c.id)).toEqual(['b', 'c', 'd', 'a', 'e'])
    expect(s.done).toBe(0)
  })

  it('undoes ratings one at a time, back to the start', () => {
    const s = answer(answer(start(), 'again'), 'good')
    const first = session.undo(s, 0)
    expect(first.removed?.cardId).toBe('b')
    expect(first.session.revealed).toBe(true)
    const second = session.undo(first.session, 0)
    expect(second.session.queue.map((c) => c.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(session.undo(second.session, 0).removed).toBeNull()
  })

  it('lets the current card finish when time runs out', () => {
    let s = start({ limitMs: 1000 })
    s = answer(s, 'good', 500)
    expect(session.isFinished(s)).toBe(false)
    s = answer(s, 'again', 1500)
    expect(session.isFinished(s)).toBe(true)
  })

  it('does not count paused time', () => {
    let s = session.pause(start(), 1000)
    s = session.resume(s, 60_000)
    expect(session.studied(s, 61_000)).toBe(2000)
  })
})
