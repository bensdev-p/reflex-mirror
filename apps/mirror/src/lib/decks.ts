import { useEffect } from 'react'
import { checkAnki, lastDeck, startAnki, useAnki } from './ankiReview'
import { isFinished } from './session'
import { beginReview, useStore } from './store'

export interface DeckChoice {
  id: string
  name: string
  due: number
}

interface Decks {
  /** Set when cards can't be reviewed right now. */
  problem: { title: string; detail: string } | null
  loading: boolean
  /** True while Anki syncs and gets the first card ready. */
  starting: boolean
  decks: DeckChoice[]
  /** The deck to offer first. */
  first: DeckChoice | null
  unfinished: { done: number; total: number | null } | null
  begin: (deck: DeckChoice, options: { limit?: number; limitMs?: number }) => void
}

const problems: Record<string, { title: string; detail: string }> = {
  offline: {
    title: "Can't reach Anki",
    detail: 'Open Anki on this computer. If it is open, check that the AnkiConnect add-on is installed, then restart Anki.',
  },
  noProfile: { title: 'Choose a profile in Anki', detail: 'Anki is open and waiting for you to pick one.' },
  outdated: { title: 'AnkiConnect needs an update', detail: 'In Anki, choose Tools, Add-ons, Check for Updates.' },
  busy: { title: 'Anki is busy', detail: "If Anki's window is asking something, answer it there. The mirror goes on by itself." },
  syncChoice: {
    title: 'Choose which cards to keep',
    detail: "This computer and AnkiWeb can't be combined. In Anki's window, Upload replaces the cards on AnkiWeb with the ones here. Download does the opposite.",
  },
  noBackup: { title: 'Back up Anki first', detail: 'In Anki, choose File, Create Backup. The mirror goes on by itself.' },
  refused: { title: "Anki didn't let Reflex in", detail: 'AnkiConnect has an API key set. The setup guide explains where it goes.' },
  backend: { title: "Reflex's backend stopped", detail: 'Start it again with npm run dev.' },
}

export function ankiProblem(state: string, message: string, profile = '') {
  if (state === 'wrongProfile') {
    return {
      title: 'Anki has another profile open',
      detail: `Reflex only touches ${profile || 'the test profile'}. In Anki, choose File, Switch Profile.`,
    }
  }
  return problems[state] ?? { title: "Anki isn't connected", detail: message }
}

/** One view of the decks, whether they come from Anki or from the sample cards. */
export function useDecks(): Decks {
  const live = useStore((s) => s.settings.cards === 'anki')
  const fault = useStore((s) => s.faults.anki)
  const cards = useStore((s) => s.cards)
  const session = useStore((s) => s.session)
  const started = useStore((s) => s.started)
  const { status, decks, review, starting } = useAnki()

  useEffect(() => {
    if (!live) return
    void checkAnki(true)
    const timer = window.setInterval(() => void checkAnki(), 5000)
    return () => window.clearInterval(timer)
  }, [live])

  // Until the settings are in, it isn't known whose cards to offer.
  if (!started) {
    return { problem: null, loading: true, starting: false, decks: [], first: null, unfinished: null, begin: () => undefined }
  }

  if (live) {
    const state = fault ? 'offline' : status?.state
    return {
      problem: state && state !== 'ready' ? ankiProblem(state, status?.message ?? '', status?.profile) : null,
      loading: !state,
      starting,
      decks,
      first: decks.find((deck) => deck.id === lastDeck()) ?? decks[0] ?? null,
      unfinished: review?.card ? { done: review.reviewed, total: review.limit } : null,
      begin: (deck, options) => void startAnki(deck, options),
    }
  }

  if (!cards || fault) {
    return {
      problem: { title: "The cards didn't load", detail: 'Everything else still works.' },
      loading: false,
      starting: false,
      decks: [],
      first: null,
      unfinished: null,
      begin: () => undefined,
    }
  }
  const all = { id: 'all', name: 'All decks', due: cards.cards.length }
  const inDeck = (id: string) => (id === 'all' ? cards.cards : cards.cards.filter((card) => card.deck === id))
  return {
    problem: null,
    loading: false,
    starting: false,
    decks: [all, ...cards.decks.map((deck) => ({ ...deck, due: inDeck(deck.id).length }))],
    first: all,
    unfinished: session && !isFinished(session) ? { done: session.done, total: session.total } : null,
    begin: (deck, options) => beginReview(deck.id === 'all' ? 'Sample cards' : deck.name, inDeck(deck.id), options),
  }
}
