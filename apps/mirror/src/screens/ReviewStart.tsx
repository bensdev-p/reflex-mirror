import { Check, Play } from 'lucide-react'
import { useState } from 'react'
import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { beginReview, useStore } from '../lib/store'
import { MORNING_LIMIT } from './Home'

export function ReviewStart() {
  const anki = useStore((s) => (s.faults.anki ? null : s.anki))
  const [deck, setDeck] = useState<string | null>(null)

  if (!anki) {
    return (
      <Screen>
        <Title subtitle="Open Anki on the computer and it will appear here.">Anki isn't connected</Title>
      </Screen>
    )
  }

  const cards = deck ? anki.cards.filter((card) => card.deck === deck) : anki.cards
  const label = anki.decks.find((d) => d.id === deck)?.name ?? 'Anki'
  const options = [
    { id: null, name: 'All decks', count: anki.cards.length },
    ...anki.decks.map((d) => ({ ...d, count: anki.cards.filter((card) => card.deck === d.id).length })),
  ]

  return (
    <Screen>
      <Title>Review</Title>
      <div className="mt-14 flex flex-col">
        {options.map((option) => {
          const selected = option.id === deck
          return (
            <button
              key={option.name}
              aria-pressed={selected}
              onClick={() => setDeck(option.id)}
              className={`-mx-6 flex items-center justify-between rounded-3xl px-6 py-6 text-[44px] ${selected ? 'bg-glass font-medium text-mint' : 'font-light'}`}
            >
              <span className="flex items-center gap-6">
                {option.name}
                {selected && <Check size={44} />}
              </span>
              <span className="tabular-nums">{option.count} due</span>
            </button>
          )
        })}
      </div>
      <div className="mt-14">
        <MainButton onClick={() => beginReview(label, cards, { limit: MORNING_LIMIT })}>
          <Play size={52} fill="currentColor" />
          {cards.length < MORNING_LIMIT ? `Review ${cards.length} cards` : `Morning ${MORNING_LIMIT}`}
        </MainButton>
        <div className="mt-6 grid grid-cols-2 gap-6">
          <QuietButton disabled={cards.length <= 10} className="disabled:opacity-40" onClick={() => beginReview(label, cards, { limit: 10 })}>
            Quick 10
          </QuietButton>
          <QuietButton onClick={() => beginReview(label, cards, { limitMs: 5 * 60_000 })}>Five minutes</QuietButton>
        </div>
      </div>
    </Screen>
  )
}
