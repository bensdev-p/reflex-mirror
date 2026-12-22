import { Circle, CircleCheck } from 'lucide-react'
import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { diagnoses, rubric } from '../lib/stations'
import { enterRoom, navigate, useStation, useStore } from '../lib/store'

const labelOf = (id: string) => diagnoses.find((d) => d.id === id)!.label

export function StationFeedback() {
  const station = useStation()
  const asked = useStore((s) => s.asked)
  const diagnosis = useStore((s) => s.diagnosis)
  const covered = (item: (typeof rubric)[number]) => item.any.some((id) => asked.includes(id))
  const missed = rubric.filter((item) => !covered(item))
  const right = diagnosis === station.answer

  return (
    <Screen>
      <Title subtitle={`${station.patient.name}, ${station.sore} shoulder pain`}>Feedback</Title>
      <div className="mt-10 rounded-[44px] border-2 border-lavender bg-lavender/15 p-11">
        <p className="text-[50px] leading-tight font-medium text-lavender">
          {right ? 'Yes, ' : 'It was '}
          {labelOf(station.answer).toLowerCase()}
        </p>
        <p className="mt-4 text-[38px] leading-snug font-light">{station.teaching}</p>
      </div>
      <ul className="mt-9 flex flex-col gap-4 text-[40px] leading-tight font-light">
        {rubric.map((item) => (
          <li key={item.done} className={`flex items-center gap-7 ${covered(item) ? '' : 'text-muted'}`}>
            {covered(item) ? (
              <CircleCheck size={50} strokeWidth={1.6} className="text-mint" />
            ) : (
              <Circle size={50} strokeWidth={1.6} />
            )}
            {item.done}
            {!covered(item) && <span className="sr-only">, missed</span>}
          </li>
        ))}
      </ul>
      <p className="mt-8 text-[38px] leading-snug">
        {missed.length ? `Next time: ${missed[0].tip}` : 'You covered every item for this station.'}
      </p>
      <div className="flex-1" />
      <p className="pt-6 text-[30px] text-muted">{station.review}</p>
      <div className="mt-6 mb-16 flex gap-6">
        <MainButton onClick={() => navigate('practice')}>Next patient</MainButton>
        <QuietButton className="shrink-0 px-14 text-[46px]" onClick={() => enterRoom(station.id)}>
          Try again
        </QuietButton>
      </div>
    </Screen>
  )
}
