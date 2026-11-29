import type { Equipment, Exercise, MuscleId } from '../types'
import { inferSecondary } from './muscles'

/**
 * Works out what a typed exercise name trains, so a new exercise only needs its name.
 * 1. Closest exercise in the library (share of words in common) when it's a clear match.
 * 2. Otherwise keyword rules ("row" → back, "curl" → biceps, "leg curl" → hamstrings, …).
 * Equipment comes from words like dumbbell / cable / smith; helpers via inferSecondary.
 */

export interface Guess {
  primary: MuscleId[]
  secondary: MuscleId[]
  equipment: Equipment
  /** the library exercise it was matched to, if any */
  like?: string
}

const EQUIPMENT_WORDS: Array<[RegExp, Equipment]> = [
  [/\b(smith|machine|hammer strength|iso[- ]?lateral|pec deck|leg press)\b/, 'machine'],
  [/\b(cable|rope|pulley)\b/, 'cable'],
  [/\b(dumbbells?|db)\b/, 'dumbbell'],
  [/\b(kettlebells?|kb)\b/, 'kettlebell'],
  [/\b(barbell|bb|ez[- ]?bar|landmine|trap bar|hex bar)\b/, 'barbell'],
  [/\b(band|resistance)\b/, 'other'],
  [/\b(push ?ups?|pull ?ups?|chin ?ups?|dips?|plank|bodyweight|sit ?ups?|burpees?|crunch(es)?)\b/, 'bodyweight'],
]

// most specific first: the first rule that matches a phrase claims it
const RULES: Array<[RegExp, MuscleId[]]> = [
  [/\b(leg curls?|hamstring curls?|nordic|rdl|romanian|stiff[- ]?leg|good ?mornings?)\b/, ['hamstring', 'gluteal']],
  [/\b(back extensions?|hyper ?extensions?|hypers?|lower back|superman)\b/, ['lower-back']],
  [/\b(deadlifts?|rack pulls?)\b/, ['lower-back', 'hamstring', 'gluteal']],
  [/\b(leg extensions?|quads?|sissy|sleds?|prowler)\b/, ['quadriceps']],
  [/\b(squats?|leg press|lunges?|step ?ups?|split squats?|hack)\b/, ['quadriceps', 'gluteal']],
  [/\b(hip thrusts?|glutes?|bridges?|kickbacks?|abduct(ion|or)s?)\b/, ['gluteal']],
  [/\b(adduct(ion|or)s?|inner thighs?)\b/, ['adductors']],
  [/\b(calf|calves|calf raises?)\b/, ['calves']],
  [/\b(shrugs?|traps?)\b/, ['trapezius']],
  [/\b(face pulls?|rear delts?|reverse fly|reverse pec)\b/, ['deltoids', 'upper-back']],
  [/\b(lateral raises?|side raises?|front raises?|shoulders?|delts?|deltoids?|overhead press|military|arnold|ohp)\b/, ['deltoids']],
  [/\b(triceps?|pushdowns?|push ?downs?|skull ?crushers?|kickbacks? tricep|french press|dips?)\b/, ['triceps']],
  [/\b(wrist|forearms?|grip|farmers?)\b/, ['forearm']],
  [/\b(curls?|biceps?|preacher)\b/, ['biceps']],
  [/\b(rows?|rowing|pull ?downs?|pulldowns?|pull ?ups?|chin ?ups?|lats?|back|pullovers?)\b/, ['upper-back']],
  [/\b(chest|bench|pecs?|fly|flyes|flies|push ?ups?|chest press|incline press|decline press)\b/, ['chest']],
  [/\b(obliques?|twists?|woodchops?|side bends?|pallof)\b/, ['obliques']],
  [/\b(abs?|crunch(es)?|sit ?ups?|planks?|core|leg raises?|knee raises?|rollouts?|hollow)\b/, ['abs']],
  [/\b(press)\b/, ['chest']],
]

const STOP = new Set(['the', 'a', 'with', 'on', 'and', 'of', 'to'])

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => w.replace(/s$/, ''))

function equipmentOf(name: string): Equipment | undefined {
  return EQUIPMENT_WORDS.find(([re]) => re.test(name))?.[1]
}

function closest(name: string, library: Exercise[]): Exercise | undefined {
  const mine = new Set(words(name))
  if (!mine.size) return undefined
  let best: Exercise | undefined
  let score = 0
  for (const e of library) {
    const theirs = new Set(words(e.name))
    const shared = [...mine].filter((w) => theirs.has(w)).length
    const s = shared / new Set([...mine, ...theirs]).size
    if (s > score) [best, score] = [e, s]
  }
  return score >= 0.6 ? best : undefined
}

export function guessExercise(name: string, library: Exercise[]): Guess {
  const lower = ` ${name.toLowerCase()} `
  const typedEquipment = equipmentOf(lower)
  const match = closest(name, library)
  if (match) return { primary: match.primary, secondary: match.secondary, equipment: typedEquipment ?? match.equipment, like: match.name }

  const primary: MuscleId[] = []
  let rest = lower
  for (const [re, muscles] of RULES) {
    const g = new RegExp(re.source, 'g')
    if (!g.test(rest)) continue
    rest = rest.replace(g, ' ') // a phrase counts once ("leg curl" is not also a biceps "curl")
    for (const m of muscles) if (!primary.includes(m)) primary.push(m)
  }
  return { primary, secondary: inferSecondary(primary), equipment: typedEquipment ?? 'other' }
}
