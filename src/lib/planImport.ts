import type { Exercise, Routine, RoutineColor } from '../types'
import { guessExercise } from '../brain/guessExercise'
import { uid } from './format'

/**
 * Round trip with ChatGPT / Claude: the prompt asks for the program in one fixed JSON block, the user
 * pastes the reply back, and we turn it into saved workouts. Exercise names are matched to the library
 * (exact, then closest); anything unknown becomes a custom exercise with guessed muscles.
 */

export const PLAN_FORMAT = `
FORMAT FOR THE APP — after your explanation, end your reply with the program in exactly this form so I can import it into my app. One code block, valid JSON, nothing after it:
\`\`\`hevy-plan
{
  "name": "Short program name",
  "days": [
    {
      "name": "Push A",
      "exercises": [
        { "name": "Bench Press", "sets": 4, "reps": 8 },
        { "name": "Incline Dumbbell Press", "sets": 3, "reps": 10 }
      ]
    }
  ]
}
\`\`\`
Rules: one entry per training day (no rest days), common gym exercise names (equipment first, e.g. "Cable Lateral Raise", "Dumbbell Romanian Deadlift"), sets 1–10, reps a single whole number (use the top of a range), max 12 exercises per day.`

export interface PlanExercise {
  name: string
  sets: number
  reps: number
}
export interface PlanDay {
  name: string
  exercises: PlanExercise[]
}
export interface Plan {
  name: string
  days: PlanDay[]
}

/** Pulls the plan JSON out of a pasted reply: the ```hevy-plan block, any ```json block, or the outermost {...}. */
export function extractPlan(text: string): Plan {
  const fenced = text.match(/```(?:hevy-plan|json)?\s*([\s\S]*?)```/i)?.[1]
  const raw = fenced?.includes('"days"') ? fenced : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  if (!raw || !raw.includes('{')) throw new Error('No plan found. Paste the whole reply, including the code block at the end.')
  let data: unknown
  try {
    // tolerate the usual chat slips: smart quotes and trailing commas
    data = JSON.parse(
      raw
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/,\s*([}\]])/g, '$1'),
    )
  } catch {
    throw new Error("Couldn't read the plan. Ask the AI to resend just the hevy-plan code block.")
  }
  return validate(data)
}

const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = typeof n === 'string' ? parseInt(n.match(/\d+/g)?.pop() ?? '', 10) : Number(n) // "8-10" → 10
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : dflt
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function validate(data: unknown): Plan {
  const d = data as { name?: unknown; days?: unknown }
  if (!d || !Array.isArray(d.days)) throw new Error('That plan has no "days" list.')
  const days: PlanDay[] = d.days
    .slice(0, 7)
    .map((day: { name?: unknown; exercises?: unknown }, i: number) => ({
      name: text(day?.name, 40) || `Day ${i + 1}`,
      exercises: (Array.isArray(day?.exercises) ? day.exercises : [])
        .slice(0, 12)
        .map((e: { name?: unknown; sets?: unknown; reps?: unknown }) => ({
          name: text(e?.name, 50),
          sets: clamp(e?.sets, 1, 10, 3),
          reps: clamp(e?.reps, 1, 50, 10),
        }))
        .filter((e: PlanExercise) => e.name),
    }))
    .filter((day: PlanDay) => day.exercises.length)
  if (!days.length) throw new Error('The plan has no exercises in it.')
  return { name: text(d.name, 40) || 'AI plan', days }
}

export interface Resolved {
  plan: PlanExercise
  exercise: Exercise
  /** true when it isn't in the library and will be created */
  isNew: boolean
}

/** Match each planned exercise to the library; unknown names become new custom exercises (not saved yet). */
export function resolveExercises(plan: Plan, library: Exercise[]): Resolved[][] {
  const byName = new Map(library.map((e) => [e.name.toLowerCase(), e]))
  const made = new Map<string, Exercise>() // the same new name on two days → one exercise
  return plan.days.map((day) =>
    day.exercises.map((p) => {
      const key = p.name.toLowerCase()
      const exact = byName.get(key) ?? byName.get(key.replace(/s$/, ''))
      if (exact) return { plan: p, exercise: exact, isNew: false }
      const g = guessExercise(p.name, library)
      const close = g.like ? byName.get(g.like.toLowerCase()) : undefined
      if (close) return { plan: p, exercise: close, isNew: false }
      const again = made.get(key)
      if (again) return { plan: p, exercise: again, isNew: true }
      const e: Exercise = { id: uid(), name: p.name, equipment: g.equipment, primary: g.primary, secondary: g.secondary, custom: true }
      made.set(key, e)
      return { plan: p, exercise: e, isNew: true }
    }),
  )
}

const COLORS: RoutineColor[] = ['blue', 'green', 'orange', 'purple', 'pink', 'teal', 'yellow']

/** Workouts to save, one per plan day, named "<day>" (prefixed with the plan when days are generic). */
export function toRoutines(plan: Plan, resolved: Resolved[][]): Routine[] {
  return plan.days.map((day, i) => ({
    id: uid(),
    name: /^day \d+$/i.test(day.name) ? `${plan.name} · ${day.name}` : day.name,
    color: COLORS[i % COLORS.length],
    icon: 'dumbbell',
    exercises: resolved[i].map((r) => ({ exerciseId: r.exercise.id, sets: r.plan.sets, reps: r.plan.reps })),
  }))
}

// "We sent you to the AI for a plan": set when the chat opens, cleared once a plan is imported.
// It lapses after a day. The pop-up opens by itself only once per request (shown = "snoozed"),
// so "Not now" or swiping it away is final; asking the AI again re-arms it.
const AWAITING = 'hevy-awaiting-plan'
const SNOOZE = 'hevy-plan-snoozed'
const DAY = 864e5
export const awaitPlan = (): void => {
  localStorage.setItem(AWAITING, String(Date.now()))
  localStorage.removeItem(SNOOZE)
}
export const isAwaitingPlan = (): boolean => Date.now() - Number(localStorage.getItem(AWAITING) || 0) < DAY
export const clearAwaitingPlan = (): void => localStorage.removeItem(AWAITING)
export const snoozePlan = (): void => localStorage.setItem(SNOOZE, String(Date.now()))
/** should the pop-up open by itself right now (not in the first seconds, while you're still heading to the AI) */
export const shouldOfferPlan = (): boolean =>
  isAwaitingPlan() &&
  Date.now() - Number(localStorage.getItem(AWAITING) || 0) > 4000 &&
  Number(localStorage.getItem(SNOOZE) || 0) < Number(localStorage.getItem(AWAITING) || 0)
