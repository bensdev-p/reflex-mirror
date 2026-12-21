import { QuietButton, Screen } from '../components/ui'
import { navigate } from '../lib/store'

export function ReviewProblem({ title, detail }: { title: string; detail: string }) {
  return (
    <Screen>
      <div className="flex flex-1 flex-col justify-center gap-10 pb-40">
        <p className="text-7xl leading-tight font-semibold text-balance">{title}</p>
        <p className="text-[44px] leading-snug font-light">{detail}</p>
        <QuietButton data-autofocus onClick={() => navigate('home')}>
          Go home
        </QuietButton>
      </div>
    </Screen>
  )
}
