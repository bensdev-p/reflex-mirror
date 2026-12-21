import type { ReactNode } from 'react'
import { BookIcon, MagnifierIcon, MicroscopeIcon, StethoscopeIcon } from '../components/GameIcons'
import { Screen, Title } from '../components/ui'
import { navigate } from '../lib/store'

const games: { id: string; name: string; icon: ReactNode }[] = [
  { id: 'doctordle', name: 'Doctordle', icon: <StethoscopeIcon /> },
  { id: 'pathordle', name: 'Pathordle', icon: <MicroscopeIcon /> },
  { id: 'openevidence', name: 'OpenEvidence', icon: <BookIcon /> },
  { id: 'differential', name: 'Differential', icon: <MagnifierIcon /> },
]

export function Games() {
  return (
    <Screen>
      <Title>
        Daily
        <br />
        games
      </Title>
      <div className="mt-20 grid grid-cols-2 gap-9">
        {games.map(({ id, name, icon }, i) => (
          <button
            key={id}
            data-autofocus={i === 0 || undefined}
            onClick={() => navigate(`play/${id}`)}
            className="flex h-[430px] flex-col items-center justify-center gap-9 rounded-[64px] border-2 border-edge bg-glass active:bg-white/15"
          >
            <span className="size-60">{icon}</span>
            <span className="text-[48px] leading-none font-medium">{name}</span>
          </button>
        ))}
      </div>
    </Screen>
  )
}
