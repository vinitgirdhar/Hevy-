import type { Exercise, MuscleId, Session, SetEntry } from '../types'
import { MUSCLES } from './muscles'
import { load } from './bodyweight'
import { e1rm } from './recovery'
import { summarize } from './stats'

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
  /** muscles by hard sets (primary 1, secondary ½), biggest first, share of the biggest */
  muscles: Array<{ id: MuscleId; name: string; sets: number; share: number }>
  /** heaviest single effort of the day by estimated 1RM, body weight included */
  best: { exerciseId: string; set: SetEntry; e1rm: number } | null
}

const same = (a: Session, b: Session) => (a.routineId ? a.routineId === b.routineId : a.name.trim().toLowerCase() === b.name.trim().toLowerCase())

export function workoutRecap(s: Session, all: Session[], exercises: Record<string, Exercise | undefined>): WorkoutRecap {
  const earlier = all.filter((x) => x.id !== s.id && x.startedAt < s.startedAt && same(x, s)).sort((a, b) => b.startedAt - a.startedAt)
  const now = summarize([s])
  const last = earlier[0] ? summarize([earlier[0]]) : null
  const ring = (v: number, prev: number | undefined): RecapRing => ({ value: v, ratio: prev ? v / prev : null })

  const tally = new Map<MuscleId, number>()
  let best: WorkoutRecap['best'] = null
  for (const ex of s.exercises) {
    const e = exercises[ex.exerciseId]
    for (const set of ex.sets) {
      if (!set.done) continue
      if (e && !set.warmup) {
        for (const m of e.primary) tally.set(m, (tally.get(m) ?? 0) + 1)
        for (const m of e.secondary ?? []) tally.set(m, (tally.get(m) ?? 0) + 0.5)
      }
      const est = set.reps ? e1rm(load(set), set.reps) : 0
      if (est > (best?.e1rm ?? 0)) best = { exerciseId: ex.exerciseId, set, e1rm: est }
    }
  }
  const ranked = [...tally].sort((a, b) => b[1] - a[1])
  const top = ranked[0]?.[1] ?? 1
  return {
    volume: ring(now.volume, last?.volume),
    sets: ring(now.sets, last?.sets),
    reps: ring(now.reps, last?.reps),
    nth: earlier.length + 1,
    muscles: ranked.slice(0, 5).map(([id, n]) => ({ id, name: MUSCLES[id].name, sets: n, share: n / top })),
    best,
  }
}
