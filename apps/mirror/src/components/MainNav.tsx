import { Gamepad2, GalleryVerticalEnd, Layers, Sun } from 'lucide-react'
import { navigate } from '../lib/store'

const tabs = [
  { route: 'home', label: 'Today', Icon: Sun },
  { route: 'review', label: 'Review', Icon: GalleryVerticalEnd },
  { route: 'practice', label: 'Practice', Icon: Layers },
  { route: 'play', label: 'Play', Icon: Gamepad2 },
]

export function MainNav({ route }: { route: string }) {
  return (
    <nav className="absolute inset-x-24 bottom-16 grid grid-cols-4 rounded-[44px] bg-glass p-3">
      {tabs.map(({ route: target, label, Icon }) => {
        const active = target === route
        return (
          <button
            key={target}
            aria-current={active ? 'page' : undefined}
            onClick={() => navigate(target)}
            className={`flex flex-col items-center gap-2 rounded-[34px] py-5 text-[30px] font-medium ${active ? 'bg-white/10 text-mint' : 'text-paper'}`}
          >
            <Icon size={52} strokeWidth={1.6} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
