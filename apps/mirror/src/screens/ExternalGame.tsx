import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { navigate, useStore } from '../lib/store'

const sites: Record<string, { name: string; url?: string }> = {
  doctordle: { name: 'Doctordle', url: 'https://doctordle.net/' },
  pathordle: { name: 'Pathordle', url: 'https://pathordle.org/' },
  openevidence: { name: 'OpenEvidence' },
}

/** Placeholder for the Phase 5 launcher, which will keep a way back to the mirror on screen. */
export function ExternalGame() {
  const route = useStore((s) => s.route)
  const site = sites[route.replace('play/', '')]
  if (!site) return null
  return (
    <Screen>
      <Title>{site.name}</Title>
      <p className="mt-12 text-[46px] leading-snug font-light">
        {site.url
          ? 'This game opens in a new browser tab for now. It will open inside the mirror later.'
          : 'This one needs a link to the game before it can open.'}
      </p>
      <div className="flex-1" />
      <div className="mb-24 flex flex-col gap-6">
        {site.url && <MainButton onClick={() => window.open(site.url, '_blank', 'noopener')}>Open {site.name}</MainButton>}
        <QuietButton data-autofocus={site.url ? undefined : true} className="py-11 text-[46px]" onClick={() => navigate('play')}>
          Back to games
        </QuietButton>
      </div>
    </Screen>
  )
}
