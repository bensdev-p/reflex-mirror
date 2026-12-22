import { MotionConfig, motion } from 'motion/react'
import { useEffect, useState, type ComponentType } from 'react'
import { Boot } from './components/Boot'
import { ErrorBoundary } from './components/ErrorBoundary'
import { MainNav } from './components/MainNav'
import { Stage } from './components/Stage'
import { VoiceStatus } from './components/VoiceStatus'
import { useIdle } from './lib/idle'
import { dispatch, listenToKeyboard, moveFocus, useRemote } from './lib/remote'
import { stepAway } from './lib/ankiReview'
import { stations } from './lib/stations'
import { loadServices, navigate, useStore } from './lib/store'
import { useListening, useVoice, useVoiceModel } from './lib/voice'
import { conversesOn, listensOn } from './lib/voiceRules'
import { Ambient } from './screens/Ambient'
import { DailyDifferential } from './screens/DailyDifferential'
import { ExternalGame } from './screens/ExternalGame'
import { Games } from './screens/Games'
import { Home } from './screens/Home'
import { PracticeList } from './screens/PracticeList'
import { ReviewComplete } from './screens/ReviewComplete'
import { Reviewer } from './screens/Reviewer'
import { ReviewStart } from './screens/ReviewStart'
import { Room } from './screens/Room'
import { Settings } from './screens/Settings'
import { StationBrief } from './screens/StationBrief'
import { StationDiagnosis } from './screens/StationDiagnosis'
import { StationFeedback } from './screens/StationFeedback'

const screens: Record<string, ComponentType> = {
  ambient: Ambient,
  home: Home,
  review: ReviewStart,
  'review/session': Reviewer,
  'review/complete': ReviewComplete,
  practice: PracticeList,
  ...Object.fromEntries(stations.map(({ id }) => [`practice/${id}`, StationBrief])),
  'practice/room': Room,
  'practice/diagnosis': StationDiagnosis,
  'practice/feedback': StationFeedback,
  play: Games,
  'play/doctordle': ExternalGame,
  'play/pathordle': ExternalGame,
  'play/openevidence': ExternalGame,
  'play/differential': DailyDifferential,
  settings: Settings,
}

const withNav = new Set(['home', 'review', 'practice', 'play'])
/** Someone may be thinking or doing their hair here, so these screens never time out. */
const neverIdle = new Set(['review/session', 'practice/room'])

export function App() {
  const route = useStore((s) => (s.route in screens ? s.route : 'home'))
  const settings = useStore((s) => s.settings)
  const [booting, setBooting] = useState(() => window.location.hash === '')
  const [asleep, setAsleep] = useState(false)
  const Screen = screens[route]
  const online = useStore((s) => s.backendOnline)
  const voiceReady = useVoice((s) => s.model?.state === 'ready')

  useEffect(listenToKeyboard, [])

  useEffect(() => {
    void loadServices()
    const retry = window.setInterval(() => {
      if (!useStore.getState().backendOnline) void loadServices()
    }, 15_000)
    return () => window.clearInterval(retry)
  }, [])

  useEffect(() => {
    if (route === 'ambient') stepAway()
  }, [route])

  useEffect(() => {
    document.querySelector<HTMLElement>('[data-stage] [data-autofocus]')?.focus()
  }, [route])

  useIdle(settings.ambientAfterSeconds * 1000, () => {
    if (route !== 'ambient' && !neverIdle.has(route)) navigate('ambient')
  })
  useIdle(settings.sleepAfterMinutes * 60_000, () => {
    if (!neverIdle.has(route)) setAsleep(true)
  })

  useVoiceModel(settings.voice, online)
  useListening(settings.voice && online && voiceReady && !asleep && !booting && listensOn(route), conversesOn(route))

  useRemote((action) => {
    switch (action) {
      case 'home':
        navigate(route === 'home' ? 'ambient' : 'home')
        return true
      case 'undo':
        window.history.back()
        return true
      case 'hold':
        if (withNav.has(route)) navigate('settings')
        return true
      case 'primary': {
        const focused = document.activeElement as HTMLElement | null
        if (focused?.closest('[data-stage]')) focused.click()
        return true
      }
      case 'start':
        document.querySelector<HTMLElement>('[data-stage] [data-autofocus]')?.click()
        return true
      case 'left':
      case 'right':
      case 'up':
      case 'down':
        moveFocus(action)
        return true
      default:
        return false
    }
  }, true)

  return (
    <MotionConfig reducedMotion="user">
      <Stage>
        <motion.main
          key={route}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <ErrorBoundary fallback={<ScreenFailed />}>
            <Screen />
          </ErrorBoundary>
        </motion.main>
        {withNav.has(route) && <MainNav route={route} />}
        <VoiceStatus />
        {booting && <Boot onDone={() => setBooting(false)} />}
        {asleep && <Asleep onWake={() => setAsleep(false)} />}
      </Stage>
    </MotionConfig>
  )
}

function ScreenFailed() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-12 text-center">
      <p className="text-5xl font-semibold">This screen stopped working</p>
      <button className="rounded-3xl bg-mint px-16 py-8 text-4xl font-semibold text-ink" onClick={() => dispatch('home')}>
        Go home
      </button>
    </div>
  )
}

function Asleep({ onWake }: { onWake: () => void }) {
  useRemote(() => {
    onWake()
    return true
  })
  return <button aria-label="Wake the mirror" className="absolute inset-0 z-40 bg-black" onClick={onWake} />
}
