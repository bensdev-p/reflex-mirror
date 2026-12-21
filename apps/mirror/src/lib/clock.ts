import { useEffect, useState } from 'react'

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}

export function formatTime(now: number, use24Hour: boolean) {
  const date = new Date(now)
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const hours = date.getHours()
  return use24Hour ? `${String(hours).padStart(2, '0')}:${minutes}` : `${hours % 12 || 12}:${minutes}`
}

export const formatDate = (now: number) =>
  new Date(now).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

export function formatCountdown(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function formatDuration(ms: number) {
  const seconds = Math.round(ms / 1000)
  return seconds < 60 ? `${seconds} sec` : `${Math.floor(seconds / 60)} min ${seconds % 60} sec`
}
