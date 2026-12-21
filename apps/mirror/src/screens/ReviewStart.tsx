import { Check, Play } from 'lucide-react'
import { useState } from 'react'
import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { useDecks } from '../lib/decks'
import { MORNING_LIMIT, morning } from './Home'

/** What fits above the buttons. The decks with the most cards due come first. */
const MOST_DECKS = 7

export function ReviewStart() {
  const { problem, loading, decks, first, starting, begin } = useDecks()
  const [picked, setPicked] = useState<string | null>(null)

  if (problem) {
    return (
      <Screen>
        <Title subtitle={problem.detail}>{problem.title}</Title>
      </Screen>
    )
  }

  const deck = decks.find((d) => d.id === picked) ?? first
  if (!deck) {
    return (
      <Screen>
        <Title subtitle={loading ? undefined : 'No cards are due in Anki right now.'}>{loading ? 'Review' : 'All caught up'}</Title>
      </Screen>
    )
  }

  const shown = decks.slice(0, MOST_DECKS)
  if (!shown.includes(deck)) shown[MOST_DECKS - 1] = deck

  return (
    <Screen>
      <Title>Review</Title>
      <div className="mt-14 flex flex-col">
        {shown.map((option) => {
          const selected = option === deck
          return (
            <button
              key={option.id}
              aria-pressed={selected}
              onClick={() => setPicked(option.id)}
              className={`-mx-6 flex items-center justify-between gap-8 rounded-3xl px-6 py-6 text-[44px] ${selected ? 'bg-glass font-medium text-mint' : 'font-light'}`}
            >
              <span className="flex min-w-0 items-center gap-6">
                <span className="truncate">{option.name}</span>
                {selected && <Check size={44} className="shrink-0" />}
              </span>
              <span className="shrink-0 tabular-nums">{option.due} due</span>
            </button>
          )
        })}
      </div>
      <div className="mt-auto mb-[300px]">
        <MainButton disabled={starting} onClick={() => begin(deck, morning(deck))}>
          {!starting && <Play size={52} fill="currentColor" />}
          {starting ? 'Getting your cards' : deck.due < MORNING_LIMIT ? `Review ${deck.due} cards` : `Morning ${MORNING_LIMIT}`}
        </MainButton>
        <div className="mt-6 grid grid-cols-2 gap-6">
          <QuietButton disabled={starting || deck.due <= 10} className="disabled:opacity-40" onClick={() => begin(deck, { limit: 10 })}>
            Quick 10
          </QuietButton>
          <QuietButton disabled={starting} className="disabled:opacity-40" onClick={() => begin(deck, { limitMs: 5 * 60_000 })}>Five minutes</QuietButton>
        </div>
      </div>
    </Screen>
  )
}
