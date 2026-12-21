import { useState } from 'react'
import { MainButton, QuietButton, Screen, Title } from '../components/ui'
import { navigate } from '../lib/store'
import game from '@content/games/differential.json'

export function DailyDifferential() {
  const [shown, setShown] = useState(1)
  const [answered, setAnswered] = useState(false)
  const allShown = shown === game.clues.length

  return (
    <Screen>
      <Title subtitle={answered ? undefined : 'What is the diagnosis?'}>Differential</Title>
      {answered ? (
        <div className="mt-16">
          <p className="text-[46px] font-light">
            {shown === 1 ? 'You used 1 clue.' : `You used ${shown} clues.`} The answer is
          </p>
          <p className="mt-8 text-[88px] leading-[1.05] font-semibold tracking-tight text-gold">{game.answer}</p>
          <p className="mt-4 text-[50px]">{game.alias}</p>
          <p className="mt-14 border-t-2 border-edge pt-12 text-[46px] leading-snug font-light">{game.explanation}</p>
        </div>
      ) : (
        <ol className="mt-14 flex flex-col gap-8">
          {game.clues.slice(0, shown).map((clue, i) => (
            <li key={clue} className={`flex gap-8 text-[44px] leading-snug ${i === shown - 1 ? '' : 'font-light text-muted'}`}>
              <span className="w-10 shrink-0 font-medium text-gold tabular-nums">{i + 1}</span>
              {clue}
            </li>
          ))}
        </ol>
      )}
      <div className="flex-1" />
      <div className="mb-24">
        {answered ? (
          <MainButton onClick={() => navigate('play')}>Done</MainButton>
        ) : (
          <div className="flex flex-col gap-6">
            {!allShown && <MainButton onClick={() => setShown(shown + 1)}>Next clue</MainButton>}
            <QuietButton className="py-11 text-[46px]" onClick={() => setAnswered(true)}>
              Show the diagnosis
            </QuietButton>
          </div>
        )}
      </div>
    </Screen>
  )
}
