import { expect, test } from 'vitest'
import { introducesSelf, understand, type Understood } from './understand'
import type { ExamRequest, Movement } from '../lib/stations'

const exam = (action: Movement, side: ExamRequest['side'], requestedRange: ExamRequest['requestedRange'] = 'maximum') =>
  ({ kind: 'exam', action, side, requestedRange }) as const
const ask = (topic: string): Understood => ({ kind: 'history', topic })
const last = exam('shoulder_flexion', 'right')

const CASES: [string, Understood, ExamRequest?][] = [
  ['Can you raise both of your arms out to your sides?', exam('shoulder_abduction', 'bilateral')],
  ['Raise your arms in front of you as high as you can', exam('shoulder_flexion', 'bilateral')],
  ['Please lift your right arm up over your head', exam('shoulder_flexion', 'right')],
  ['Okay, now lift your left arm out to the side.', exam('shoulder_abduction', 'left')],
  ['How high can you raise your arm?', exam('shoulder_flexion', 'right')],
  ['Raise your right arm to 90 degrees', exam('shoulder_flexion', 'right', 90)],
  ['Lift both arms out to the side to shoulder height', exam('shoulder_abduction', 'bilateral', 90)],
  ['Raise your right arm. Stop when it hurts.', exam('shoulder_flexion', 'right', 'until_pain')],
  ['Raise your arms forward and stop as soon as you feel pain', exam('shoulder_flexion', 'bilateral', 'until_pain')],
  ['Abduct your right shoulder', exam('shoulder_abduction', 'right')],
  ['Move your arms backwards', exam('shoulder_extension', 'bilateral')],
  ['Extend your left arm behind you', exam('shoulder_extension', 'left')],
  ['Reach across your body with your right arm', exam('shoulder_adduction', 'right')],
  ['Put your left hand on your right shoulder', exam('shoulder_adduction', 'left')],
  ['Keep your elbows at 90 degrees and rotate your arms outward', exam('external_rotation', 'bilateral')],
  ['With your elbows at your sides, turn your hands out', exam('external_rotation', 'bilateral')],
  ['Now rotate your right arm in toward your belly', exam('internal_rotation', 'right')],
  ['Bend your elbows', exam('elbow_flexion', 'bilateral')],
  ['Straighten your left elbow', exam('elbow_extension', 'left')],
  ['Can you raise your arms, all right?', exam('shoulder_flexion', 'bilateral')],
  ['Now the left', exam('shoulder_flexion', 'left'), last],
  ['And the other arm?', exam('shoulder_flexion', 'left'), last],
  ['Do that again but stop when it hurts', exam('shoulder_flexion', 'right', 'until_pain'), last],
  ['Now out to the side', exam('shoulder_abduction', 'right'), last],
  ['Now both arms', exam('shoulder_flexion', 'bilateral'), last],
  ['You can lower your arms', { kind: 'lower' }, last],
  ['Put your arms back down', { kind: 'lower' }, last],
  ['Relax', { kind: 'lower' }, last],
  ['Could you stand up for me?', { kind: 'position', to: 'stand' }],
  ['Have a seat', { kind: 'position', to: 'sit' }],
  ['Let me move your arm for you', { kind: 'unsupported', what: 'Hands-on examination' }],
  ['Push up against my hand', { kind: 'unsupported', what: 'Hands-on examination' }],
  ['I would like to do the empty can test', { kind: 'unsupported', what: 'Named shoulder tests' }],
  ['Turn your palms up', { kind: 'unsupported', what: 'That movement' }],
  ['Move your neck side to side', { kind: 'unsupported', what: 'That movement' }],
  ['One more time please', exam('shoulder_flexion', 'right'), last],
  ['What have you tried for it?', ask('medicines')],
  ['Reach behind your back', { kind: 'unsupported', what: 'That movement' }],
  ['Hi, what brings you in today?', ask('opening')],
  ["My name is Sam and I'm a medical student", ask('introduction')],
  ["Hi, I'm a medical student. What brings you in today?", ask('opening')],
  // The way the recognizer writes it
  ['raise your right arm to ninety degrees', exam('shoulder_flexion', 'right', 90)],
  ['ON A SCALE OF ONE TO TEN HOW BAD IS IT', ask('severity')],
  ['End the station', { kind: 'finish' }],
  ['Where does it hurt?', ask('location')],
  ['When does it hurt?', ask('aggravating')],
  ['Does it hurt when you raise your arm?', ask('aggravating')],
  ['What makes it worse?', ask('aggravating')],
  ['Does anything make it better?', ask('relieving')],
  ['How did it start?', ask('onset')],
  ['When did the pain start?', ask('duration')],
  ['How long has this been going on?', ask('duration')],
  ['On a scale of 1 to 10, how bad is it?', ask('severity')],
  ['Can you describe the pain?', ask('quality')],
  ['Does the pain go anywhere else?', ask('radiation')],
  ['Does it wake you up at night?', ask('night')],
  ['Any numbness or tingling?', ask('numbness')],
  ['Do you feel weak in that arm?', ask('weakness')],
  ['Did you fall or injure it?', ask('injury')],
  ['Have you had this problem before?', ask('before')],
  ['Have you had any fevers?', ask('systemic')],
  ['Is your shoulder stiff?', ask('stiffness')],
  ['Do you have trouble getting dressed?', ask('daily')],
  ['How does this affect your daily activities?', ask('daily')],
  ['Any neck pain?', ask('neck')],
  ['Are you taking anything for it?', ask('medicines')],
  ['Do you have any allergies?', ask('allergies')],
  ['Do you have any other medical problems?', ask('conditions')],
  ['What do you do for work?', ask('work')],
  ['Is there anything you are worried about?', ask('concerns')],
  ['Thank you. When did it start?', ask('duration')],
  ['Thank you, that is everything', ask('thanks')],
  ['What is the capital of France?', { kind: 'unknown' }],
  ['', { kind: 'unknown' }],
]

test.each(CASES)('%s', (text, want, last) => {
  expect(understand(text, { last, sore: 'right' })).toEqual(want)
})

test('without a side, he moves the arm he came in about', () => {
  expect(understand('Raise your arm', { sore: 'left' })).toEqual(exam('shoulder_flexion', 'left'))
})

test('hears an introduction inside a question', () => {
  expect(introducesSelf("Hi, I'm a medical student. What brings you in today?")).toBe(true)
  expect(introducesSelf('What brings you in today?')).toBe(false)
})
