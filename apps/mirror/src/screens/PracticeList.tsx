import { ChevronRight } from 'lucide-react'
import { Screen, Title } from '../components/ui'
import { navigate } from '../lib/store'
import station from '@content/cases/shoulder-pain.json'

const later = [
  { title: 'Fatigue', type: 'Complete history' },
  { title: 'Seeking reassurance', type: 'Communication and counseling' },
]

export function PracticeList() {
  return (
    <Screen>
      <Title subtitle="Choose a patient to see.">Practice</Title>
      <div className="mt-20 flex flex-col gap-8">
        <button
          data-autofocus
          onClick={() => navigate(`practice/${station.id}`)}
          className="flex items-center justify-between rounded-[48px] border-2 border-edge bg-glass p-12 text-left"
        >
          <span>
            <span className="block text-[64px] leading-tight font-semibold">{station.title}</span>
            <span className="mt-3 block text-[40px] font-light">
              {station.type}, {station.minutes} min
            </span>
          </span>
          <ChevronRight size={72} className="text-mint" />
        </button>
        {later.map(({ title, type }) => (
          <div key={title} className="px-12 py-7">
            <p className="text-[52px] font-medium text-muted">{title}</p>
            <p className="mt-1 text-[36px] font-light text-muted">{type}. Coming later.</p>
          </div>
        ))}
      </div>
    </Screen>
  )
}
