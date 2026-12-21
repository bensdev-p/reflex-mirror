import { useEffect, useMemo, useRef } from 'react'
import { playAnkiAudio } from '../lib/ankiReview'
import type { AnkiCard } from '../lib/api'
import { useStore } from '../lib/store'
import { cardDocument } from './cardDocument'

/**
 * Shows a card exactly as its template intends, in a frame that can run the template's scripts
 * but has no access to Reflex, its data or its controls.
 */
export function CardFrame({ card, scrollSignal, onMore }: { card: AnkiCard; scrollSignal: number; onMore: (more: boolean) => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const cardColors = useStore((s) => s.settings.cardColors)
  const cardZoom = useStore((s) => s.settings.cardZoom)
  const page = useMemo(() => cardDocument(card, { cardColors, cardZoom }), [card, cardColors, cardZoom])

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const message = event.data?.card
      if (typeof message?.more === 'boolean') onMore(message.more)
      if (message?.audio) playAnkiAudio()
    }
    // Tapping a card moves the keyboard into its frame, which would cut off the remote.
    const takeFocusBack = () =>
      window.setTimeout(() => {
        if (document.activeElement === frame.current) {
          frame.current?.blur()
          window.focus()
        }
      })
    window.addEventListener('message', listen)
    window.addEventListener('blur', takeFocusBack)
    return () => {
      window.removeEventListener('message', listen)
      window.removeEventListener('blur', takeFocusBack)
    }
  }, [onMore])

  useEffect(() => {
    if (scrollSignal > 0) frame.current?.contentWindow?.postMessage({ scroll: true }, '*')
  }, [scrollSignal])

  return <iframe ref={frame} title={card.revealed ? 'Answer' : 'Question'} sandbox="allow-scripts" srcDoc={page} className="size-full" />
}
