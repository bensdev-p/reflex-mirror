import { describe, expect, it } from 'vitest'
import { cardDocument } from './cardDocument'

const build = (html: string, cardColors: 'mirror' | 'deck' = 'mirror') =>
  cardDocument(
    { id: '1', deck: 'Neuro', template: 2, revealed: false, html, ratings: [] },
    { cardColors, cardZoom: 2 },
    'http://127.0.0.1:5173',
  )

describe('card page', () => {
  it('marks the card the way Anki does, so template styles match', () => {
    expect(build('Hi')).toContain('<body class="card card2 nightMode night_mode">')
  })

  it('swaps sound markers for a button and drops typing boxes', () => {
    const page = build('Listen [anki:play:q:0] [[type:Front]]')
    expect(page).toContain('Play sound</button>')
    expect(page).not.toContain('[anki:play')
    expect(page).not.toContain('[[type:')
  })

  it('loads the math code only for cards with math', () => {
    expect(build('CO')).not.toContain('MathJax')
    expect(build('\\(CO\\)')).toContain('MathJax')
  })

  it('changes colors only in mirror mode', () => {
    expect(build('Hi')).toContain('background: transparent')
    expect(build('Hi', 'deck')).not.toContain('background: transparent')
  })
})
