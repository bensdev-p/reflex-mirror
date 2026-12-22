import { useEffect, useRef, useState } from 'react'
import type { Station } from '../lib/stations'
import { ExamRoom } from './examRoom'

/** The 3D patient. Hands over the room once he is ready, and null when it goes away. */
export default function PatientScene({ station, onRoom }: { station: Station; onRoom: (room: ExamRoom | null) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  useEffect(() => {
    const leaving = new AbortController()
    ExamRoom.open(host.current!, station, leaving.signal)
      .then((room) => {
        if (!room) return
        setReady(true)
        onRoom(room)
      })
      .catch((error: unknown) => {
        if (!leaving.signal.aborted) setFailure(error)
      })
    return () => {
      leaving.abort()
      onRoom(null)
    }
  }, [station, onRoom])

  if (failure) throw failure
  return (
    <div className="relative size-full overflow-hidden">
      <div ref={host} className="size-full" role="img" aria-label={`${station.patient.name} in the exam room`} />
      {!ready && <PatientArriving />}
    </div>
  )
}

export function PatientArriving() {
  return (
    <p className="absolute inset-0 flex items-center justify-center bg-[#2a2622] text-4xl text-muted">The patient is coming in</p>
  )
}
