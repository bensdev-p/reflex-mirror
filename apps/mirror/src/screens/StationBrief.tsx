import { Clock } from 'lucide-react'
import { ShoulderArt } from '../components/ShoulderArt'
import { MainButton, Screen, Title } from '../components/ui'
import { enterRoom } from '../lib/store'
import station from '@content/cases/shoulder-pain.json'

export function StationBrief() {
  return (
    <Screen>
      <Title subtitle={station.type}>{station.title}</Title>
      <p className="mt-12 flex items-center gap-7 text-[46px] font-light">
        <Clock size={64} strokeWidth={1.6} className="text-mint" />
        {station.minutes} min
      </p>
      <p className="mt-12 max-w-[620px] text-[46px] leading-snug font-light">{station.instructions}</p>
      <ShoulderArt className="absolute right-0 bottom-60 h-[920px]" />
      <div className="flex-1" />
      <MainButton className="relative mb-24" onClick={enterRoom}>
        Enter room
      </MainButton>
    </Screen>
  )
}
