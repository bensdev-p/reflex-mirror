import type { ExamRequest, Movement, Side } from '../lib/stations'

/** What a student's words ask for. */
export type Understood =
  | ({ kind: 'exam' } & ExamRequest)
  | { kind: 'position'; to: 'stand' | 'sit' }
  | { kind: 'lower' }
  | { kind: 'finish' }
  | { kind: 'history'; topic: string }
  /** Understood, but he can't do it yet. */
  | { kind: 'unsupported'; what: string }
  | { kind: 'unknown' }

/*
 * Plain rules turn what the student says into a request, so this runs offline, costs nothing and always
 * gives the same answer. The case file decides what the patient then does or says.
 */

const MOVE =
  /\b(rais|lift|bring|mov|reach|put|stretch|swing|turn|rotat|bend|flex|extend|straighten|abduct|adduct|touch|curl|hold|elevat|point|open|cross|do|try|show|go)(e|es|ing|t|te)?\b/
const LIMB = /\b(arms?|elbows?|hands?|forearms?|shoulders?|palms?)\b/
const HISTORY_START =
  /^(and |so |okay |ok )*(does|do|did|is|are|was|were|has|have|had|what|when|where|why|how|any|tell me|describe|which)\b/
const EXAM_ANYWAY =
  /^(and |so |okay |ok )*(how (far|high)|do you mind|are you able to|do this|do that|what happens (if|when) you)\b/

/** A student saying who they are, perhaps together with a first question. */
const INTRODUCTION = /\b(my name is|introduce myself|i m (doctor|dr|one of the|a (\w+ )?student))\b/
export const introducesSelf = (text: string) => INTRODUCTION.test(clean(text))

/** First match wins, so the specific questions come before the general ones. */
const TOPICS: [string, RegExp][] = [
  ['night', /\b(night|sleep\w*|wak(e|es|ing)|lie|lying|roll\w*)\b/],
  ['numbness', /\b(numb\w*|tingl\w*|pins and needles|sensation)\b/],
  ['weakness', /\b(weak\w*|strength|drop(ping)? things)\b/],
  ['systemic', /\b(fevers?|chills|sweats?|weight|appetite)\b/],
  ['stiffness', /\b(stiff\w*|frozen|stuck|loosen\w*|range of motion)\b/],
  [
    'daily',
    /\b(dress\w*|jacket|coat|shirt|bra|seat ?belt|daily|everyday|day to day|activities|hard to do|trouble doing|able to do|can t you do|difficult\w*)\b/,
  ],
  ['neck', /\bneck\b/],
  ['allergies', /\ballerg\w*/],
  ['relieving', /\b(better|relie\w*|eases?|helps?|improves?)\b/],
  ['medicines', /\b(medicines?|medications?|meds|pills|drugs|taking|taken|take|tried|ibuprofen|painkillers?)\b/],
  ['before', /\b(before|previous\w*|ever had|in the past|past (injur\w+|problems?)|history of shoulder)\b/],
  ['injury', /\b(injur\w*|fall|fell|fallen|trauma|accident|hit|hurt yourself|pop|popped)\b/],
  [
    'conditions',
    /\b(medical (conditions?|problems?|history)|health (conditions?|problems?)|other (conditions?|illness\w*)|diabet\w*|surger\w*|healthy)\b/,
  ],
  ['work', /\b(work|job|occupation|living|hobb\w+|sports?)\b/],
  ['concerns', /\b(worr\w*|concern\w*|afraid|scared|think is (going on|wrong|causing)|expect\w*)\b/],
  ['severity', /\b(how bad|scale|severe|severity|out of (10|ten)|(1|one|0|zero) to (10|ten)|rate)\b/],
  ['radiation', /\b(radiat\w*|spread\w*|travel\w*|go(es)? (anywhere|down|up)|move(s)? anywhere|anywhere else|shoot\w*)\b/],
  [
    'aggravating',
    /\b(worse|worsens?|aggravat\w*|trigger\w*|brings? it on|when (does|do) (it|your|the)|(hurts?|pain\w*) (when|if|to)|overhead|makes? it hurt)\b/,
  ],
  ['quality', /\b(feel like|describe|kind of pain|type of pain|sharp|dull|ach(e|y|ing)|burning|throbbing|constant)\b/],
  ['location', /\b(where|which (shoulder|arm|side)|point to|show me (exactly )?where)\b/],
  ['duration', /\b(how long|when did|since when|how many (days|weeks|months)|come and go)\b/],
  ['onset', /\b(how did|start\w*|began|begin|onset|cause\w*|what happened|doing when)\b/],
  ['opening', /\b(brings? you|going on|how can i help|what can i do for you)\b/],
  ['introduction', INTRODUCTION],
  [
    'opening',
    /\b(the (problem|matter)|how are you|hello|hi|hey|good (morning|afternoon|evening)|tell me (more|about)|what s wrong|your (shoulder|pain|symptoms?))\b/,
  ],
  ['thanks', /\b(thank(s| you)|all done|we re done|that s (all|everything)|goodbye|bye)\b/],
]

const NUMBERS: Record<string, string> = {
  thirty: '30',
  forty: '40',
  'forty five': '45',
  sixty: '60',
  ninety: '90',
  'one twenty': '120',
}

const clean = (t: string) =>
  t
    .toLowerCase()
    .replace(/°/g, ' degrees ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(all right|alright|that s right|right (now|there|here|away|about|up))\b/g, ' ')
    .replace(/\b(forty five|one twenty|thirty|forty|sixty|ninety)\b/g, (n) => NUMBERS[n])
    .replace(/\s+/g, ' ')
    .trim()

function sideOf(t: string, last: ExamRequest | null, sore: Side): ExamRequest['side'] | null {
  if (/\b(both|bilateral\w*|arms|elbows|hands|each)\b/.test(t) && !/\b(left|right) (arm|elbow|hand|shoulder)\b/.test(t))
    return 'bilateral'
  if (/\b(other|opposite) (arm|side|one|elbow)\b/.test(t) && last) return last.side === 'left' ? 'right' : 'left'
  if (/\b(good|healthy|normal|unaffected) (arm|side|one|shoulder)\b/.test(t)) return sore === 'left' ? 'right' : 'left'
  const m = t.match(/\b(left|right)\b/) // "left hand on your right shoulder" moves the left
  return (m?.[1] as Side | undefined) ?? null
}

function rangeOf(t: string, rotating: boolean): ExamRequest['requestedRange'] {
  if (
    /\b(until|till|when|once|as soon as|before|where|if) (it|you|that)( \w+)? (start\w* )?(to )?(hurts?|feel\w*|pain\w*|get\w*)|\b(stop|until|till) .*\b(hurts?|pain\w*)\b/.test(
      t,
    ) &&
    !/\beven (if|when|though)\b/.test(t)
  )
    return 'until_pain'
  if (rotating) return 'maximum' // "elbows at 90 degrees" sets the start, not the turn
  const n = t.match(/\b(\d{1,3}) degrees?\b/) ?? t.match(/\bto (\d{2,3})\b/)
  if (n) return Math.min(180, +n[1])
  if (/\b(shoulder (height|level|high)|parallel|half ?way|horizontal)\b/.test(t)) return 90
  return 'maximum'
}

function actionOf(t: string): Movement | null {
  if (
    /\b(external\w*|outward\w*) rotat\w*|\brotat\w* (\w+ ){0,4}(out|outward|outwards|external\w*|away)\b|\bexternally\b/.test(t)
  )
    return 'external_rotation'
  if (/\b(internal\w*|inward\w*) rotat\w*|\brotat\w* (\w+ ){0,4}(in|inward|inwards|internal\w*)\b|\binternally\b/.test(t))
    return 'internal_rotation'
  if (/\b(turn|swing|move|bring)\w* (\w+ ){0,3}(hands?|forearms?) (\w+ ){0,3}(out|outward|outwards|away|apart)\b/.test(t))
    return 'external_rotation'
  if (/\b(turn|swing|move|bring)\w* (\w+ ){0,3}(hands?|forearms?) (\w+ ){0,4}(in|inward|inwards|belly|stomach|tummy)\b/.test(t))
    return 'internal_rotation'
  if (
    /\badduct\w*|\bacross\b|\b(other|opposite|left|right) shoulder\b.*|\bcross (your|both)\b/.test(t) &&
    /\badduct|\bacross|\bcross|\b(hand|arm) (on|to)\b|\btouch|\breach/.test(t)
  )
    return 'shoulder_adduction'
  const forward = /\b(forwards?|front|ahead)\b/.test(t)
  if (/\b(bend|flex|curl)\w*\b/.test(t) && /\belbows?|\bforearms?/.test(t)) return 'elbow_flexion'
  if (/\bcurl\w*/.test(t)) return 'elbow_flexion'
  if (
    /\b(straighten\w*|extend\w*|unbend\w*)\b/.test(t) &&
    (/\belbows?/.test(t) || (/\bstraighten/.test(t) && !/\b(out|up|side|sides)\b/.test(t) && !forward))
  )
    return 'elbow_extension'
  if (
    /\b(backwards?|behind you|extension|to(wards?)? the back)\b/.test(t) ||
    (/\bback\b/.test(t) && !/\bback (up|down|to)\b/.test(t))
  )
    return 'shoulder_extension'
  if (forward) return 'shoulder_flexion'
  if (
    /\babduct\w*|\bsideways\b|\blateral\w*|\b(to|at|towards?) (the|your|each|either|one)? ?sides?\b|\bout\b|\blike (wings|a t|an airplane)\b/.test(
      t,
    )
  )
    return 'shoulder_abduction'
  if (
    /\bflexion\b|\bflex (your|the|both)( \w+)? shoulders?\b|\b(overhead|above|up|ceiling|sky|high|rais\w*|lift\w*|elevat\w*)\b/.test(
      t,
    )
  )
    return 'shoulder_flexion'
  return null
}

function clause(t: string, last: ExamRequest | null, sore: Side): Understood {
  if (!t) return { kind: 'unknown' }
  if (/^(end|finish|stop) (the |this )?(station|exam|interview|visit)$/.test(t)) return { kind: 'finish' }
  if (
    /\b(neer|hawkins|empty can|full can|drop arm|speeds?|yergasons?|obriens?|apprehension|spurlings?|lift off|belly press)( \w+)? (test|sign|maneuver)\b|\bempty can\b/.test(
      t,
    )
  )
    return { kind: 'unsupported', what: 'Named shoulder tests' }
  if (
    /\b(resist\w*|against (me|my)|push (up|out|in|down)|don t let me|passive\w*)\b|\b(let me|i m going to|i ll|i will|i am going to) (\w+ )?(move|lift|raise|bend|rotate|press|touch|feel)\b/.test(
      t,
    )
  )
    return { kind: 'unsupported', what: 'Hands-on examination' }
  if (
    /\bbehind (your|the) (back|head|neck)\b|\b(scratch|shrug)\w*\b|\b(turn|rotate|face) (\w+ )?palms?\b|\b(move|turn|tilt|bend|raise|lift|touch|rotate)\w* (\w+ ){0,2}(neck|head|chin|legs?|knees?|wrists?|fingers?|feet|foot)\b|\btouch your (back|nose|toes)\b/.test(
      t,
    )
  )
    return { kind: 'unsupported', what: 'That movement' }

  if (/\b(have|take) a seat\b/.test(t)) return { kind: 'position', to: 'sit' }
  const historyLike = HISTORY_START.test(t) && !EXAM_ANYWAY.test(t)
  if (!historyLike) {
    if (/\b(stand|get) up\b|\bstand\b|\bon your feet\b/.test(t)) return { kind: 'position', to: 'stand' }
    if (/\bsit\b/.test(t)) return { kind: 'position', to: 'sit' }
    if (
      /^(please |now |and |you can )*(stop|relax|rest)( now| please| there)?$/.test(t) ||
      (/\b(lower|relax|drop|let|bring|put|rest)\b/.test(t) &&
        /\b(down|lower|relax|rest|drop|hang)\b/.test(t) &&
        (LIMB.test(t) || /\b(it|them|back)\b/.test(t)))
    )
      return { kind: 'lower' }

    let action = actionOf(t)
    const side = sideOf(t, last, sore)
    const follow =
      last &&
      !LIMB.test(t.replace(/\b(other|left|right|same|good|both) arms?\b/g, '')) &&
      (side || action || /\b(again|repeat|once more|one more time|same|until|stop)\b/.test(t))
    if (action && !LIMB.test(t) && !last && !/\b(abduct|adduct|rotat|flexion|extension|reach|overhead)/.test(t)) action = null
    // "Now the left", "again, but stop when it hurts", "now out to the side"
    if (follow) {
      const again = action ?? last.action
      return { kind: 'exam', action: again, side: side ?? last.side, requestedRange: rangeOf(t, /rotation/.test(again)) }
    }
    if (action && (MOVE.test(t) || /\b\w+(ion)\b/.test(t)))
      return { kind: 'exam', action, side: side ?? sore, requestedRange: rangeOf(t, /rotation/.test(action)) }
  }
  const topic = TOPICS.find(([, re]) => re.test(t))?.[0]
  return topic ? { kind: 'history', topic } : { kind: 'unknown' }
}

/** `last` is the previous exam request, for "now the left". `sore` is the side the patient came in about. */
export function understand(text: string, { last = null, sore }: { last?: ExamRequest | null; sore: Side }): Understood {
  const parts = text
    .split(/[.!?;]+/)
    .map(clean)
    .filter(Boolean)
    .map((t) => clause(t, last, sore))
  const order = ['unsupported', 'exam', 'position', 'lower', 'finish', 'history', 'unknown']
  // "Thanks. When did it start?" is about the second part
  const polite = ['opening', 'introduction', 'thanks']
  const small = (r: Understood) => (r.kind === 'history' ? (polite.indexOf(r.topic) + 1) / 10 : 0)
  const rank = (r: Understood) => order.indexOf(r.kind) + small(r)
  const best = parts.sort((a, b) => rank(a) - rank(b))[0] ?? { kind: 'unknown' }
  // "Raise your right arm. Stop when it hurts."
  if (best.kind === 'exam' && best.requestedRange === 'maximum') {
    return { ...best, requestedRange: rangeOf(clean(text), /rotation/.test(best.action)) }
  }
  return best
}
