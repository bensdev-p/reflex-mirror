import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExamRoom, Reaction } from '../patient/examRoom'
import { introducesSelf, understand } from '../patient/understand'
import { useSpeech } from './speech'
import { examined, outcome, type ExamRequest, type Mood, type Station } from './stations'
import { addToVisit, navigate, useStore } from './store'
import { setPatientSpeaking } from './voice'

const readingTime = (text: string) => 900 + text.length * 55
/** Sound lingers in a room after he stops. */
const ECHO_MS = 350

/**
 * One visit: what the student asks, what the patient answers, and what that counts for. It works without
 * the 3D patient too, with the answers as text.
 */
export function useVisit(station: Station) {
  const room = useRef<ExamRoom | null>(null)
  const turn = useRef(0)
  const lastExam = useRef<ExamRequest | null>(null)
  const hurt = useRef(false)
  const [line, setLine] = useState('')
  const [hint, setHint] = useState('')
  const [speaking, setSpeaking] = useState(false)

  const say = useCallback(
    async (id: string) => {
      const mine = ++turn.current
      const text = station.lines[id]
      setLine(text)
      setSpeaking(true)
      setPatientSpeaking(true)
      if (room.current) await room.current.say(id)
      else await new Promise((resolve) => window.setTimeout(resolve, readingTime(text)))
      if (mine !== turn.current) return
      setSpeaking(false)
      await new Promise((resolve) => window.setTimeout(resolve, ECHO_MS))
      if (mine === turn.current) setPatientSpeaking(false)
    },
    [station],
  )

  useEffect(
    () => () => {
      turn.current++
      setPatientSpeaking(false)
    },
    [],
  )

  const react = useCallback(
    (reaction: Reaction) => {
      const untilPain = lastExam.current?.requestedRange === 'until_pain'
      const has = (id: string) => id in station.lines
      if (reaction === 'started') hurt.current = false
      if (reaction === 'hurts') {
        hurt.current = true
        if (!untilPain && has('arc')) void say('arc')
      }
      if (reaction === 'eased') void say('eases')
      if (reaction === 'stuck' && has('limit')) void say('limit')
      if (reaction === 'reached') {
        if (!hurt.current) void say('painless')
        else if (untilPain) void say('stopped')
      }
    },
    [station, say],
  )

  const enter = useCallback(
    (next: ExamRoom | null) => {
      room.current = next
      next?.onReaction(react)
    },
    [react],
  )

  const ask = (topic: string) => {
    const answer = station.history[topic]
    addToVisit([topic])
    setHint('')
    room.current?.setMood(answer.mood as Mood)
    void say(answer.line)
  }

  const examine = (request: ExamRequest) => {
    lastExam.current = request
    addToVisit(examined(useStore.getState().asked, request))
    setHint('')
    if (!room.current) return void say(outcome(station, request))
    room.current.setMood('neutral')
    if (!room.current.examining) void say('okay')
    void room.current.examine(request)
  }

  const hear = (text: string, spoken: boolean) => {
    const request = understand(text, { last: lastExam.current, sore: station.sore })
    if (introducesSelf(text)) addToVisit(['introduction'])
    setHint('')
    switch (request.kind) {
      case 'exam':
        examine(request)
        break
      case 'history':
        ask(request.topic)
        break
      case 'position':
        if (request.to === 'stand') room.current?.stand()
        else room.current?.sit()
        void say('okay')
        break
      case 'lower':
        room.current?.lowerArms()
        break
      case 'finish':
        navigate('practice/diagnosis')
        break
      case 'unsupported':
        setHint(`${request.what} can't be done here yet.`)
        break
      case 'unknown':
        // A cough or a stray word isn't a question
        if (spoken && text.trim().split(/\s+/).length < 3) return false
        void say('unsure')
    }
    return true
  }
  useSpeech(hear)

  return { line, hint, speaking, enter, ask, examine }
}
