import { Check, Clock, Copy } from 'lucide-react'
import { MainButton, Screen } from '../components/ui'
import { useAnki } from '../lib/ankiReview'
import { formatDuration } from '../lib/clock'
import { navigate, useStore } from '../lib/store'

const syncResult = {
  off: '',
  synced: 'Synced with AnkiWeb',
  failed: "Couldn't sync. Your reviews are saved and will sync later.",
  choice: "Anki has a question about syncing. Answer it in Anki's window.",
}

export function ReviewComplete() {
  const { summary, progress } = useStore()
  const sync = useAnki((s) => s.sync)
  const counts = [...progress.previousDays, progress.completed]
  const most = Math.max(...counts, 1)
  const days = counts.map((count, i) => {
    const date = new Date()
    date.setDate(date.getDate() - (counts.length - 1 - i))
    return { count, name: date.toLocaleDateString('en-US', { weekday: 'long' }) }
  })

  return (
    <Screen>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex size-64 items-center justify-center rounded-full border-[12px] border-mint text-mint">
          <Check size={130} strokeWidth={2.2} />
        </div>
        <h1 className="mt-14 text-[124px] leading-[1.02] font-semibold tracking-[-0.03em]">
          Review
          <br />
          complete
        </h1>
        {summary && (
          <div className="mt-16 flex items-center divide-x-2 divide-edge text-[44px] font-light">
            <p className="flex items-center gap-5 pr-10">
              <Copy size={52} className="text-mint" strokeWidth={1.6} />
              {summary.cards} {summary.cards === 1 ? 'card' : 'cards'}
            </p>
            <p className="flex items-center gap-5 pl-10">
              <Clock size={52} className="text-mint" strokeWidth={1.6} />
              {formatDuration(summary.ms)}
            </p>
          </div>
        )}
        <p role="status" className="mt-8 h-12 text-[36px] leading-[48px] font-light text-muted">
          {sync && syncResult[sync.state]}
        </p>
        <ol className="mt-12 flex h-80 w-full items-end justify-between px-10" aria-label="Cards reviewed in the last seven days">
          {days.map(({ count, name }, i) => {
            const today = i === days.length - 1
            return (
              <li key={name} aria-label={`${name}, ${count} cards`} className="flex flex-col items-center gap-4 text-[36px]">
                {today && <span className="font-medium tabular-nums">{count}</span>}
                <span className={`w-9 rounded-full ${today ? 'bg-mint' : 'bg-mint/45'}`} style={{ height: (count / most) * 200 }} />
                <span className={today ? 'font-medium' : 'text-muted'}>{name[0]}</span>
              </li>
            )
          })}
        </ol>
      </div>
      <MainButton className="mb-24" onClick={() => navigate('home')}>
        Done
      </MainButton>
    </Screen>
  )
}
