import type { Exercise, MuscleId, Routine, Session, SetEntry } from '../types'
import { MUSCLES, MUSCLE_IDS, GROUP_LABEL, type MuscleGroup } from './muscles'

export const HOUR = 36e5
export const DAY = 24 * HOUR
const LOOKBACK = 7 * DAY
const SECONDARY = 0.5
// ponytail: no bodyweight in profile yet; used for load of bodyweight moves. Pull from body log later.
const BODYWEIGHT_KG = 70

export type MuscleState = 'recovered' | 'fatigued' | 'depleted' | 'fresh'

export interface MuscleStatus {
  id: MuscleId
  name: string
  /** 0–100 freshness */
  pct: number
  state: MuscleState
  /** hours until ≥80% */
  readyInH: number
  lastTrained?: number
  /** effective sets in last 7 days (secondary counts half) */
  weeklySets: number
  /** kg moved in last 7 days, role-weighted */
  weeklyLoad: number
}

export interface CompletedSet {
  session: Session
  exerciseId: string
  set: SetEntry
  t: number
}

/** Epley estimated 1RM. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0
  if (reps === 1) return weight
  return weight * (1 + Math.min(reps, 15) / 30)
}

export function completedSets(sessions: Session[], from = -Infinity, to = Infinity): CompletedSet[] {
  const out: CompletedSet[] = []
  for (const session of sessions) {
    for (const ex of session.exercises) {
      for (const set of ex.sets) {
        if (!set.done) continue
        const t = set.completedAt ?? session.startedAt
        if (t > from && t <= to) out.push({ session, exerciseId: ex.exerciseId, set, t })
      }
    }
  }
  return out
}

export function bestE1RMs(sessions: Session[], before = Infinity): Map<string, number> {
  const best = new Map<string, number>()
  for (const { exerciseId, set } of completedSets(sessions, -Infinity, before)) {
    if (set.warmup) continue
    const v = e1rm(set.weight, set.reps)
    if (v > (best.get(exerciseId) ?? 0)) best.set(exerciseId, v)
  }
  return best
}

/**
 * How hard one set was, ~0.5–1.1. Weighted sets: closeness to the lifter's best e1RM.
 * Bodyweight sets: rep count proxy. Warm-ups don't count.
 */
export function setEffort(set: SetEntry, bestE1RM: number): number {
  if (set.warmup || set.reps <= 0) return 0
  if (set.weight > 0 && bestE1RM > 0) {
    return clamp(0.55 + 0.5 * (e1rm(set.weight, set.reps) / bestE1RM), 0.5, 1.1)
  }
  return clamp(0.4 + set.reps / 20, 0.4, 1)
}

function roles(ex: Exercise): Array<[MuscleId, number]> {
  return [...ex.primary.map((m) => [m, 1] as [MuscleId, number]), ...ex.secondary.map((m) => [m, SECONDARY] as [MuscleId, number])]
}

function zeroes(): Record<MuscleId, number> {
  return Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>
}

/** Remaining fatigue per muscle at time `at`, in "effective hard sets" units (exponential decay). */
export function muscleFatigue(sessions: Session[], exercises: Record<string, Exercise>, at: number): Record<MuscleId, number> {
  const best = bestE1RMs(sessions, at)
  const f = zeroes()
  for (const { exerciseId, set, t } of completedSets(sessions, at - LOOKBACK, at)) {
    const ex = exercises[exerciseId]
    if (!ex) continue
    const effort = setEffort(set, best.get(exerciseId) ?? 0)
    for (const [m, w] of roles(ex)) {
      f[m] += w * effort * Math.pow(2, -(at - t) / (MUSCLES[m].halfLife * HOUR))
    }
  }
  return f
}

export function stateFor(pct: number): MuscleState {
  if (pct >= 80) return 'recovered'
  if (pct >= 50) return 'fatigued'
  return 'depleted'
}

export function analyzeMuscles(sessions: Session[], exercises: Record<string, Exercise>, at: number): MuscleStatus[] {
  const fatigue = muscleFatigue(sessions, exercises, at)
  const weeklySets = zeroes()
  const weeklyLoad = zeroes()
  const last: Partial<Record<MuscleId, number>> = {}

  for (const { exerciseId, set, t } of completedSets(sessions, -Infinity, at)) {
    const ex = exercises[exerciseId]
    if (!ex || set.warmup) continue
    for (const m of ex.primary) last[m] = Math.max(last[m] ?? 0, t)
    if (t <= at - LOOKBACK) continue
    for (const [m, w] of roles(ex)) {
      weeklySets[m] += w
      weeklyLoad[m] += w * (set.weight > 0 ? set.weight : BODYWEIGHT_KG) * set.reps
    }
  }

  return MUSCLE_IDS.map((id) => {
    const { capacity, halfLife, name } = MUSCLES[id]
    const ratio = fatigue[id] / capacity
    const pct = Math.round(100 * (1 - Math.min(1, ratio)))
    const untouched = ratio < 0.02
    return {
      id,
      name,
      pct,
      state: untouched ? 'fresh' : stateFor(pct),
      readyInH: ratio <= 0.2 ? 0 : Math.ceil(halfLife * Math.log2(ratio / 0.2)),
      lastTrained: last[id],
      weeklySets: Math.round(weeklySets[id] * 10) / 10,
      weeklyLoad: Math.round(weeklyLoad[id]),
    }
  })
}

export interface Readiness {
  label: string
  score: number
  routineId?: string
}

/** Best thing to train now: the routine whose target muscles are freshest; falls back to a split group. */
export function suggestNext(statuses: MuscleStatus[], routines: Routine[], exercises: Record<string, Exercise>): Readiness {
  const pct = Object.fromEntries(statuses.map((s) => [s.id, s.pct])) as Record<MuscleId, number>

  let best: Readiness | undefined
  for (const r of routines) {
    let sum = 0
    let weight = 0
    for (const re of r.exercises) {
      const ex = exercises[re.exerciseId]
      if (!ex) continue
      for (const [m, w] of roles(ex)) {
        sum += pct[m] * w * re.sets
        weight += w * re.sets
      }
    }
    if (!weight) continue
    const score = Math.round(sum / weight)
    if (!best || score > best.score) best = { label: r.name, score, routineId: r.id }
  }
  if (best) return best

  const groups: MuscleGroup[] = ['legs', 'push', 'pull', 'core']
  return groups
    .map((g) => {
      const ms = statuses.filter((s) => MUSCLES[s.id].group === g)
      return { label: GROUP_LABEL[g], score: Math.round(ms.reduce((a, s) => a + s.pct, 0) / ms.length) }
    })
    .sort((a, b) => b.score - a.score)[0]
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}
