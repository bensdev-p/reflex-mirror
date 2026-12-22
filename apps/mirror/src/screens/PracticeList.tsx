import { ChevronRight } from 'lucide-react'
import { Screen, Title } from '../components/ui'
import { stations } from '../lib/stations'
import { navigate } from '../lib/store'

const later = [
  { title: 'Fatigue', type: 'Complete history' },
  { title: 'Seeking reassurance', type: 'Communication and counseling' },
]

export function PracticeList() {
  return (
    <Screen>
      <Title subtitle="Choose a patient to see.">Practice</Title>
      <div className="mt-20 flex flex-col gap-8">
        {stations.map(({ id, patient, title, minutes }, i) => (
          <button
            key={id}
            data-autofocus={i === 0 || undefined}
            onClick={() => navigate(`practice/${id}`)}
            className="flex items-center justify-between rounded-[48px] border-2 border-edge bg-glass p-12 text-left"
          >
            <span>
              <span className="block text-[64px] leading-tight font-semibold">
                {patient.name}, {patient.age}
              </span>
              <span className="mt-3 block text-[40px] font-light">
                {title}, {minutes} min
              </span>
            </span>
            <ChevronRight size={72} className="text-mint" />
          </button>
        ))}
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
