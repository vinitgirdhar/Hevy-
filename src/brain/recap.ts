import type { Exercise, MuscleId, Session, SetEntry } from '../types'
import { MUSCLES } from './muscles'
import { load } from './bodyweight'
import { analyzeMuscles, e1rm, HOUR, type RecoveryProfile } from './recovery'
import { startOfWeek, summarize } from './stats'

/** hard sets per muscle per week that most people grow well on (10–20); the bar fills to this */
export const WEEKLY_TARGET = 10

/** One ring on the workout summary: this workout against the last time you did the same one. */
export interface RecapRing {
  value: number
  /** this ÷ last time; null on a first time (nothing to compare) */
  ratio: number | null
}

export interface WorkoutRecap {
  volume: RecapRing
  sets: RecapRing
  reps: RecapRing
  /** how many times this workout has been done, this one included */
  nth: number
  /**
   * muscles this workout trained (primary 1 set, secondary ½), most first: sets today, sets earlier the
   * same week, and when the muscle is ready again by the recovery model (0 = already)
   */
  muscles: Array<{ id: MuscleId; name: string; today: number; weekBefore: number; readyAt: number }>
  /**
   * per exercise, by estimated 1RM with body weight included: the top set the last time you did it
   * (null if never) and your best ever before this workout
   */
  history: Record<string, { lastTop: number | null; bestBefore: number }>
  /** heaviest single effort of the day by estimated 1RM, body weight included */
  best: { exerciseId: string; set: SetEntry; e1rm: number } | null
}

/** estimated 1RM of one set, body weight included (0 for effort-only sets) */
export const setE1rm = (set: Pick<SetEntry, 'weight' | 'reps' | 'bw'>): number => (set.reps ? e1rm(load(set), set.reps) : 0)

const same = (a: Session, b: Session) => (a.routineId ? a.routineId === b.routineId : a.name.trim().toLowerCase() === b.name.trim().toLowerCase())

export function workoutRecap(s: Session, all: Session[], exercises: Record<string, Exercise | undefined>, profile: RecoveryProfile = {}): WorkoutRecap {
  const earlier = all.filter((x) => x.id !== s.id && x.startedAt < s.startedAt && same(x, s)).sort((a, b) => b.startedAt - a.startedAt)
  const now = summarize([s])
  const last = earlier[0] ? summarize([earlier[0]]) : null
  const ring = (v: number, prev: number | undefined): RecapRing => ({ value: v, ratio: prev ? v / prev : null })

  const tallySets = (x: Session, into: Map<MuscleId, number>) => {
    for (const ex of x.exercises) {
      const e = exercises[ex.exerciseId]
      if (!e) continue
      const n = ex.sets.filter((y) => y.done && !y.warmup).length
      for (const m of e.primary) into.set(m, (into.get(m) ?? 0) + n)
      for (const m of e.secondary ?? []) into.set(m, (into.get(m) ?? 0) + n / 2)
    }
  }
  const tally = new Map<MuscleId, number>()
  tallySets(s, tally)
  const week = new Map<MuscleId, number>()
  const wk = startOfWeek(s.startedAt)
  for (const x of all) if (x.id !== s.id && x.startedAt < s.startedAt && startOfWeek(x.startedAt) === wk) tallySets(x, week)
  const end = s.endedAt ?? s.startedAt
  const status = new Map(
    analyzeMuscles(
      all.filter((x) => x.startedAt <= s.startedAt),
      exercises as Record<string, Exercise>,
      end,
      profile,
    ).map((m) => [m.id, m]),
  )
  let best: WorkoutRecap['best'] = null
  for (const ex of s.exercises) {
    for (const set of ex.sets) {
      if (!set.done) continue
      const est = setE1rm(set)
      if (est > (best?.e1rm ?? 0)) best = { exerciseId: ex.exerciseId, set, e1rm: est }
    }
  }
  // earlier sessions, newest first: last time per exercise and the best before today
  const history: WorkoutRecap['history'] = {}
  const before = all.filter((x) => x.id !== s.id && x.startedAt < s.startedAt).sort((a, b) => b.startedAt - a.startedAt)
  for (const ex of s.exercises) {
    if (history[ex.exerciseId]) continue
    let lastTop: number | null = null
    let bestBefore = 0
    for (const x of before) {
      const tops = x.exercises.filter((y) => y.exerciseId === ex.exerciseId).flatMap((y) => y.sets.filter((z) => z.done && !z.warmup).map(setE1rm))
      if (!tops.length) continue
      const top = Math.max(...tops)
      if (lastTop === null) lastTop = top
      bestBefore = Math.max(bestBefore, top)
    }
    history[ex.exerciseId] = { lastTop, bestBefore }
  }
  const ranked = [...tally].filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1])
  return {
    volume: ring(now.volume, last?.volume),
    sets: ring(now.sets, last?.sets),
    reps: ring(now.reps, last?.reps),
    nth: earlier.length + 1,
    muscles: ranked.slice(0, 6).map(([id, n]) => ({
      id,
      name: MUSCLES[id].name,
      today: n,
      weekBefore: week.get(id) ?? 0,
      readyAt: end + (status.get(id)?.readyInH ?? 0) * HOUR,
    })),
    history,
    best,
  }
}
