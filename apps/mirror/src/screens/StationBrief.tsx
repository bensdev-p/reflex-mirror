import { Clock } from 'lucide-react'
import { ShoulderArt } from '../components/ShoulderArt'
import { MainButton, Screen, Title } from '../components/ui'
import { stationById } from '../lib/stations'
import { enterRoom, useStore } from '../lib/store'

export function StationBrief() {
  const station = stationById(useStore((s) => s.route).replace('practice/', ''))
  const { name, age } = station.patient
  return (
    <Screen>
      <Title subtitle={`${name}, ${age}`}>{station.title}</Title>
      <p className="mt-12 flex items-center gap-7 text-[46px] font-light">
        <Clock size={64} strokeWidth={1.6} className="text-mint" />
        {station.type}, {station.minutes} min
      </p>
      <p className="mt-12 max-w-[620px] text-[46px] leading-snug font-light">{station.task}</p>
      <ShoulderArt className={`absolute bottom-60 h-[830px] ${station.sore === 'left' ? 'left-0 -scale-x-100' : 'right-0'}`} />
      <div className="flex-1" />
      <MainButton className="relative mb-24" onClick={() => enterRoom(station.id)}>
        Enter room
      </MainButton>
    </Screen>
  )
}
