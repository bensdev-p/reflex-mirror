import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { DeveloperPanel } from './DeveloperPanel'
import { RoomReflection } from './RoomReflection'

const WIDTH = 1080
const HEIGHT = 1920
const PANEL_WIDTH = 380
const MARGIN = 24

function useWindowSize() {
  const read = () => ({ width: window.innerWidth, height: window.innerHeight })
  const [size, setSize] = useState(read)
  useEffect(() => {
    const update = () => setSize(read())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

/**
 * Draws every screen at exactly 1080 x 1920. On a portrait display it fills the window.
 * On a laptop it is scaled down inside a mirror frame, beside the developer panel.
 */
export function Stage({ children }: { children: ReactNode }) {
  const { width, height } = useWindowSize()
  const roomPreview = useStore((s) => s.roomPreview)
  const [actualSize, setActualSize] = useState(false)
  const laptop = width > height

  const fit = laptop
    ? Math.min((height - MARGIN * 2) / HEIGHT, (width - PANEL_WIDTH - MARGIN * 2) / WIDTH)
    : Math.min(width / WIDTH, height / HEIGHT)
  const scale = laptop && actualSize ? 1 : Math.max(fit, 0.1)

  return (
    <div className={`flex h-full justify-center ${laptop ? 'gap-6 bg-[#b9a294] p-6' : 'items-center bg-black'}`}>
      <div className={laptop && actualSize ? 'h-full overflow-auto' : 'shrink-0'}>
        <div style={{ width: WIDTH * scale, height: HEIGHT * scale }}>
          <div
            data-stage
            className={`relative overflow-hidden bg-black ${laptop ? 'rounded-[90px]' : ''}`}
            style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          >
            {laptop && roomPreview && <RoomReflection />}
            {children}
            {laptop && (
              <div className="pointer-events-none absolute inset-0 z-50 rounded-[90px] border-[14px] border-[#15120f]" />
            )}
          </div>
        </div>
      </div>
      {laptop && <DeveloperPanel actualSize={actualSize} onToggleSize={() => setActualSize(!actualSize)} />}
    </div>
  )
}
