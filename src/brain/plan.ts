import type { Equipment, Exercise, MuscleId, Routine, RoutineColor } from '../types'
import { uid } from '../lib/format'
import { FOCUS_SLOTS, PROGRAMS, SLOT_EXERCISES, type Focus, type Program, type ProgramId, type Slot } from '../data/programs'
import { MUSCLE_IDS } from './muscles'

export type PlanGoal = 'muscle' | 'strength' | 'general'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type Gear = 'gym' | 'dumbbells' | 'bodyweight'

export interface PlanInput {
  days: number
  goal: PlanGoal
  experience: Experience
  gear: Gear
  minutes: number
  focus?: Focus
  program?: ProgramId
  /** per "day-item" key: how many times the user tapped swap */
  swaps?: Record<string, number>
}

export interface PlanItem {
  key: string
  slot: Slot
  main: boolean
  exerciseId: string
  sets: number
  reps: number
  alternatives: number
}

export interface PlanDay {
  name: string
  items: PlanItem[]
  minutes: number
}

export interface Plan {
  program: Program
  days: PlanDay[]
  weeklySets: Record<MuscleId, number>
}

const GEAR_ALLOWS: Record<Gear, Equipment[]> = {
  gym: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'other'],
  dumbbells: ['dumbbell', 'bodyweight', 'kettlebell'],
  bodyweight: ['bodyweight'],
}

/** [sets, reps] for main lifts and accessories. */
function scheme(goal: PlanGoal, xp: Experience): { main: [number, number]; acc: [number, number] } {
  const extra = xp === 'advanced' ? 1 : 0
  if (goal === 'strength') return { main: xp === 'beginner' ? [3, 5] : [5, 5], acc: [3 + extra, 8] }
  if (goal === 'muscle') return { main: [xp === 'beginner' ? 3 : 4, 8], acc: [3 + extra, 12] }
  return { main: [3, 10], acc: [2 + extra, 12] }
}

const MIN_PER_SET = 2.5

export function programsFor(days: number): Program[] {
  return PROGRAMS.filter((p) => p.days[days])
}

/** The program we'd pick for this person: first one that suits their experience at this frequency. */
export function recommendedProgram(days: number, xp: Experience): Program {
  const fits = programsFor(days)
  return fits.find((p) => p.bestFor.includes(xp)) ?? fits[0]
}

/** Builds a full week from a proven split, adapted to goal, experience, equipment, time and focus. */
export function buildPlan(input: PlanInput, library: Record<string, Exercise>): Plan {
  const days = Math.min(6, Math.max(2, input.days))
  const fits = programsFor(days)
  const program = fits.find((p) => p.id === input.program) ?? recommendedProgram(days, input.experience)
  const templates = program.days[days]!
  const allowed = new Set(GEAR_ALLOWS[input.gear])
  const { main, acc } = scheme(input.goal, input.experience)
  const used = new Map<string, number>() // spreads variety: the same slot picks a different lift on later days

  const candidates = (slot: Slot) => SLOT_EXERCISES[slot].filter((id) => library[id] && allowed.has(library[id].equipment))

  const planDays = templates.map((t, di): PlanDay => {
    const slots = [...t.slots]
    if (input.focus) {
      const f = FOCUS_SLOTS[input.focus]
      if (slots.some((s) => f.trigger.includes(s.slot))) slots.push({ slot: f.extra })
    }
    // trim accessories to fit the session length; main lifts always stay
    const budget = Math.max(3, Math.floor(input.minutes / (MIN_PER_SET * 3.2)))
    while (slots.length > budget) {
      const i = slots.map((s) => !s.main).lastIndexOf(true)
      if (i < 0) break
      slots.splice(i, 1)
    }

    const items: PlanItem[] = []
    const dayIds = new Set<string>()
    slots.forEach((s, ii) => {
      const opts = candidates(s.slot)
      if (!opts.length) return
      const key = `${di}-${ii}`
      const seen = used.get(s.slot) ?? 0
      let pick = (seen + (input.swaps?.[key] ?? 0)) % opts.length
      for (let n = 0; n < opts.length && dayIds.has(opts[pick]); n++) pick = (pick + 1) % opts.length
      if (dayIds.has(opts[pick])) return
      used.set(s.slot, seen + 1)
      dayIds.add(opts[pick])
      const [sets, reps] = s.main ? main : acc
      items.push({ key, slot: s.slot, main: !!s.main, exerciseId: opts[pick], sets, reps, alternatives: opts.length })
    })
    const minutes = Math.round(items.reduce((a, it) => a + it.sets, 0) * MIN_PER_SET + 5)
    return { name: t.name, items, minutes }
  })

  const weeklySets = Object.fromEntries(MUSCLE_IDS.map((id) => [id, 0])) as Record<MuscleId, number>
  for (const d of planDays)
    for (const it of d.items) {
      const ex = library[it.exerciseId]
      for (const mId of ex.primary) weeklySets[mId] += it.sets
      for (const mId of ex.secondary) weeklySets[mId] += it.sets * 0.5
    }

  return { program, days: planDays, weeklySets }
}

const COLORS: RoutineColor[] = ['yellow', 'blue', 'green', 'red', 'purple', 'orange']

export function planToRoutines(plan: Plan, prefix = ''): Routine[] {
  return plan.days.map((d, i) => ({
    id: uid(),
    name: prefix ? `${prefix} · ${d.name}` : d.name,
    color: COLORS[i % COLORS.length],
    exercises: d.items.map((it) => ({ exerciseId: it.exerciseId, sets: it.sets, reps: it.reps })),
  }))
}
