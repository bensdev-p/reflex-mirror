import { CalendarDays, CloudSun } from 'lucide-react'
import { formatDate, formatTime, useNow } from '../lib/clock'
import { useRemote } from '../lib/remote'
import { navigate, useStore } from '../lib/store'

export function Ambient() {
  const now = useNow()
  const { settings, calendar, progress, faults } = useStore()
  const weather = useStore((s) => (s.faults.weather ? null : s.weather))
  const share = Math.min(progress.completed / settings.goal, 1)

  useRemote((action) => {
    if (action === 'home' || action === 'primary') {
      navigate('home')
      return true
    }
    return false
  })

  return (
    <button aria-label="Open Reflex" onClick={() => navigate('home')} className="flex h-full w-full flex-col items-start px-24 pt-28 pb-24 text-left">
      <span className="text-[250px] leading-[0.85] font-extralight tracking-[-0.04em] tabular-nums">
        {formatTime(now, settings.use24Hour)}
      </span>
      <span className="mt-12 flex w-full items-center justify-between text-5xl font-light">
        {formatDate(now)}
        {weather && (
          <span className="flex items-center gap-5">
            <CloudSun size={60} strokeWidth={1.3} />
            {weather.temperature}°
          </span>
        )}
      </span>
      <span className="flex-1" />
      {calendar && (
        <span className="flex items-center gap-7 text-[42px] font-light">
          <CalendarDays size={52} strokeWidth={1.3} className="text-lavender" />
          {calendar.title} at {calendar.time}
        </span>
      )}
      {!faults.anki && (
        <span className="mt-12 block h-2 w-full overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full bg-mint" style={{ width: `${share * 100}%` }} />
        </span>
      )}
    </button>
  )
}
