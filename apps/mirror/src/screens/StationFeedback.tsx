import { Circle, CircleCheck } from 'lucide-react'
import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { enterRoom, navigate, useStore } from '../lib/store'
import station from '@content/cases/shoulder-pain.json'

export function StationFeedback() {
  const asked = useStore((s) => s.asked)
  const missed = station.rubric.filter((item) => !asked.includes(item.question))

  return (
    <Screen>
      <Title subtitle={station.title}>
        Station
        <br />
        feedback
      </Title>
      <ul className="mt-16 flex flex-col gap-7 text-[44px] font-light">
        {station.rubric.map((item) => {
          const done = asked.includes(item.question)
          return (
            <li key={item.question} className={`flex items-center gap-8 ${done ? '' : 'text-muted'}`}>
              {done ? <CircleCheck size={60} strokeWidth={1.6} className="text-mint" /> : <Circle size={60} strokeWidth={1.6} />}
              {item.done}
              {!done && <span className="sr-only">, missed</span>}
            </li>
          )
        })}
      </ul>
      <div className="mt-16 rounded-[44px] border-2 border-lavender bg-lavender/15 p-12">
        <p className="text-[50px] font-medium text-lavender">{missed.length ? 'Next time' : 'Nicely done'}</p>
        <p className="mt-4 text-[44px] leading-snug font-light">
          {missed.length ? missed[0].tip : 'You covered every item for this station.'}
        </p>
      </div>
      <div className="flex-1" />
      <div className="mb-24 flex gap-6">
        <MainButton onClick={enterRoom}>Try again</MainButton>
        <QuietButton className="shrink-0 px-16 text-[46px]" onClick={() => navigate('home')}>
          Done
        </QuietButton>
      </div>
    </Screen>
  )
}
