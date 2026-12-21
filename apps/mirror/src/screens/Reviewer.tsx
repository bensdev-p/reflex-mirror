import { useStore } from '../lib/store'
import { AnkiReviewer } from './AnkiReviewer'
import { SampleReviewer } from './SampleReviewer'

export function Reviewer() {
  const live = useStore((s) => s.settings.cards === 'anki')
  const started = useStore((s) => s.started)
  if (!started) return null
  return live ? <AnkiReviewer /> : <SampleReviewer />
}
