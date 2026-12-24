import type { Equipment, Exercise, Session } from '../types'
import { e1rm } from './recovery'
import { LB_PER_KG, fmtWeight, weightUnit } from '../lib/units'

/**
 * Next-workout suggestions by double progression: keep the weight and add a rep per set until every
 * working set reaches the top of your rep range, then add the smallest sensible weight step and drop
 * back to the bottom of the range. Two sessions in a row of falling strength suggest a 10% reset.
 * Needs at least MIN_SESSIONS logged sessions of the exercise; see docs/ALGORITHMS.md.
 */

export const MIN_SESSIONS = 2

export type SuggestionKind = 'reps' | 'weight' | 'reset'

export interface PlannedSet {
  weight: number
  reps: number
}

export interface Suggestion {
  kind: SuggestionKind
  sets: PlannedSet[]
  /** the change, shown bold ("+1 rep") */
  head: string
  /** why, kept short so it fits one line */
  detail: string
}

interface Range {
  low: number
  high: number
}

/** Your usual rep range, read from how many reps your first working sets land on. */
export function repRange(firstSetReps: number): Range {
  if (firstSetReps <= 5) return { low: 3, high: 6 }
  if (firstSetReps <= 8) return { low: 6, high: 10 }
  if (firstSetReps <= 12) return { low: 8, high: 12 }
  return { low: 12, high: 20 }
}

/** Smallest jump the equipment usually allows at this load. */
export function weightStep(weight: number, equipment: Equipment): number {
  if (equipment === 'bodyweight') return 0
  if (weightUnit() === 'lb') {
    // pound gyms load in 5s (10s on a heavy barbell), 2.5 on very light dumbbells / pins
    const lb = weight * LB_PER_KG
    const step = equipment === 'barbell' ? (lb >= 135 ? 10 : 5) : lb < 20 ? 2.5 : 5
    return step / LB_PER_KG
  }
  if (equipment === 'barbell') return weight >= 60 ? 5 : 2.5
  if (equipment === 'dumbbell' || equipment === 'kettlebell') return weight < 10 ? 1 : 2
  return weight < 10 ? 1 : 2.5
}

const best = (sets: PlannedSet[]) => Math.max(0, ...sets.map((s) => (s.weight > 0 ? e1rm(s.weight, s.reps) : s.reps)))
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

interface Dated {
  at: number
  sets: PlannedSet[]
}

function datedHistory(sessions: Session[], exerciseId: string, before: number): Dated[] {
  return sessions
    .filter((s) => s.startedAt < before)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((s) => ({
      at: s.startedAt,
      sets: s.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .flatMap((e) =>
          e.sets.filter((x) => x.done && !x.warmup && x.tag !== 'drop' && x.reps > 0 && !x.effort).map((x) => ({ weight: x.weight, reps: x.reps })),
        ),
    }))
    .filter((h) => h.sets.length > 0)
}

/** Working sets of an exercise per session, newest first. */
export function exerciseHistory(sessions: Session[], exerciseId: string, before: number): PlannedSet[][] {
  return datedHistory(sessions, exerciseId, before).map((h) => h.sets)
}

const DAY = 864e5
const topOf = (sets: PlannedSet[]) => Math.max(...sets.map((x) => x.weight))

/**
 * Whole weeks the exercise has been stuck: the newest 3+ sessions all at the same top weight, with
 * strength (best e1RM) no higher than where the run began. 0 when it is still moving.
 */
export function stuckWeeks(sessions: Session[], exerciseId: string, before: number): number {
  const h = datedHistory(sessions, exerciseId, before)
  if (h.length < 3) return 0
  const top = topOf(h[0].sets)
  if (top <= 0) return 0
  let i = 0
  while (i + 1 < h.length && topOf(h[i + 1].sets) === top) i++
  if (i < 2 || best(h[0].sets) > best(h[i].sets) * 1.01) return 0
  return Math.floor((h[0].at - h[i].at) / (7 * DAY))
}

/** Small jump to break a plateau: about 2.5% of the load, 0.5 to 2.5 kg (2.5 / 5 lb). */
export function microStep(weight: number): number {
  if (weightUnit() === 'lb') return (weight * LB_PER_KG >= 100 ? 5 : 2.5) / LB_PER_KG
  return Math.min(2.5, Math.max(0.5, Math.round(weight * 0.025 * 2) / 2))
}

export function suggest(history: PlannedSet[][], equipment: Equipment, stuck = 0): Suggestion | undefined {
  if (history.length < MIN_SESSIONS) return undefined
  const [last, prev, older] = history
  const { low, high } = repRange(median(history.slice(0, 3).map((h) => h[0].reps)))
  const top = Math.max(...last.map((s) => s.weight))
  const step = weightStep(top, equipment)

  // falling two sessions running: lighten ~10% and rebuild
  if (older && step > 0 && best(last) < best(prev) && best(prev) < best(older)) {
    const w = Math.max(step, Math.round((top * 0.9) / step) * step)
    return { kind: 'reset', sets: last.map(() => ({ weight: w, reps: low })), head: fmtWeight(w), detail: 'reset' }
  }

  const topSets = last.filter((s) => s.weight === top)
  if (step > 0 && topSets.every((s) => s.reps >= high)) {
    const w = top + step
    return { kind: 'weight', sets: last.map(() => ({ weight: w, reps: low })), head: `+${fmtWeight(step)}`, detail: `hit ${high} on all` }
  }

  // same weight for 2+ weeks without getting stronger: a small jump (or one more rep) breaks it
  if (stuck >= 2 && step > 0) {
    const m = microStep(top)
    return {
      kind: 'weight',
      sets: last.map((s) => (s.weight === top ? { weight: top + m, reps: s.reps } : s)),
      head: `+${fmtWeight(m)}`,
      detail: `stuck ${stuck} wk · or +1 rep`,
    }
  }

  return {
    kind: 'reps',
    sets: last.map((s) => ({ weight: s.weight, reps: step > 0 ? Math.min(high, Math.max(low, s.reps + 1)) : s.reps + 1 })),
    head: '+1 rep',
    detail: step > 0 ? `${low}–${high} range` : '',
  }
}

export function suggestFor(sessions: Session[], exercise: Exercise | undefined, before: number): Suggestion | undefined {
  if (!exercise || exercise.toFailure) return undefined
  return suggest(exerciseHistory(sessions, exercise.id, before), exercise.equipment, stuckWeeks(sessions, exercise.id, before))
}

/** Starting values for a new exercise block: the suggestion when there is one, otherwise empty weight + default reps. */
export function plannedSets(s: Suggestion | undefined, count: number, defaultReps: number): PlannedSet[] {
  return Array.from({ length: count }, (_, i) => (s ? (s.sets[i] ?? s.sets[s.sets.length - 1]) : { weight: 0, reps: defaultReps }))
}

/**
 * How many sets to lay out for an exercise in a routine: what you actually did last time you ran this
 * routine (working sets, not warm-ups or drops), so a 3-set plan you always finish in 2 stops leaving an
 * empty set behind. Falls back to the routine's number.
 */
export function routineSetCount(sessions: Session[], routineId: string | undefined, exerciseId: string, planned: number): number {
  if (!routineId) return planned
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i]
    if (s.routineId !== routineId) continue
    const n = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((x) => x.done && !x.warmup && x.tag !== 'drop')).length
    if (n) return n
  }
  return planned
}
