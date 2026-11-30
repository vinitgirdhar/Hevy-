import type { Session, SetEntry } from '../types'
import { e1rm } from './recovery'
import { load } from './bodyweight'
import { startOfDay } from './stats'

export interface LoggedSet {
  sessionId: string
  set: SetEntry
  t: number
  pr: boolean
}

export interface DayGroup {
  day: number
  sets: LoggedSet[]
  volume: number
  volumePR: boolean
}

/** PR score of a set: estimated 1RM on its load (body weight counts on bodyweight moves), else rep count. */
export function prScore(set: SetEntry): number {
  if (set.warmup || set.reps <= 0) return 0
  return load(set) > 0 ? e1rm(load(set), set.reps) : set.reps / 1000
}

/**
 * Every completed set of one exercise, oldest first, with PR flags.
 * A set is a PR only when it beats everything logged on *earlier days* (and earlier sets that day),
 * so the very first day you do an exercise sets the baseline instead of spraying trophies.
 */
export function loggedSets(sessions: Session[], exerciseId: string): LoggedSet[] {
  const out = sessions
    .flatMap((s) =>
      s.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .flatMap((e) => e.sets.filter((x) => x.done).map((set) => ({ sessionId: s.id, set, t: set.completedAt ?? s.startedAt, pr: false }))),
    )
    .sort((a, b) => a.t - b.t)
  let bestBefore = 0 // best from previous days
  let bestToday = 0
  let day = -1
  return out.map((l) => {
    const d = startOfDay(l.t)
    if (d !== day) {
      bestBefore = Math.max(bestBefore, bestToday)
      bestToday = 0
      day = d
    }
    const v = prScore(l.set)
    const pr = bestBefore > 0 && v > Math.max(bestBefore, bestToday)
    bestToday = Math.max(bestToday, v)
    return { ...l, pr }
  })
}

export function groupByDay(sets: LoggedSet[]): DayGroup[] {
  const map = new Map<number, LoggedSet[]>()
  for (const l of sets) {
    const d = startOfDay(l.t)
    map.set(d, [...(map.get(d) ?? []), l])
  }
  let bestVol = 0
  return [...map.entries()].map(([day, list]) => {
    const volume = list.reduce((a, l) => a + (l.set.warmup ? 0 : load(l.set) * l.set.reps), 0)
    const volumePR = bestVol > 0 && volume > bestVol // first day is the baseline
    bestVol = Math.max(bestVol, volume)
    return { day, sets: list, volume, volumePR }
  })
}
