import type { Session, SetEntry } from '../types'
import { e1rm } from './recovery'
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

/** Every completed set of one exercise, oldest first, with running PR flags (best est. 1RM so far). */
export function loggedSets(sessions: Session[], exerciseId: string): LoggedSet[] {
  const out = sessions
    .flatMap((s) =>
      s.exercises
        .filter((e) => e.exerciseId === exerciseId)
        .flatMap((e) => e.sets.filter((x) => x.done).map((set) => ({ sessionId: s.id, set, t: set.completedAt ?? s.startedAt, pr: false }))),
    )
    .sort((a, b) => a.t - b.t)
  let best = 0
  return out.map((l) => {
    const v = l.set.warmup ? 0 : e1rm(l.set.weight, l.set.reps)
    const pr = v > 0 && v > best
    if (pr) best = v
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
    const volume = list.reduce((a, l) => a + (l.set.warmup ? 0 : l.set.weight * l.set.reps), 0)
    const volumePR = volume > 0 && volume > bestVol
    if (volumePR) bestVol = volume
    return { day, sets: list, volume, volumePR }
  })
}

