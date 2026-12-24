import type { Session, SetEntry } from '../types'
import { load } from './bodyweight'
import { DAY, completedSets, e1rm } from './recovery'

export function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Weeks start Sunday, matching the S–S strip in the UI. */
export function startOfWeek(t: number): number {
  const d = new Date(startOfDay(t))
  d.setDate(d.getDate() - d.getDay())
  return d.getTime()
}

export function addDays(t: number, n: number): number {
  const d = new Date(t)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

export interface SessionSummary {
  sets: number
  reps: number
  exercises: number
  volume: number
  durationMs: number
  avgRestMs?: number
}

const MAX_REST = 15 * 60 * 1000

export function summarize(sessions: Session[]): SessionSummary {
  let sets = 0
  let reps = 0
  let volume = 0
  let durationMs = 0
  let restSum = 0
  let restCount = 0
  const exercises = new Set<string>()

  for (const s of sessions) {
    durationMs += Math.max(0, (s.endedAt ?? s.startedAt) - s.startedAt)
    const times: number[] = []
    for (const ex of s.exercises) {
      for (const set of ex.sets) {
        if (!set.done) continue
        sets++
        reps += set.reps
        volume += load(set) * set.reps
        exercises.add(ex.exerciseId)
        if (set.completedAt) times.push(set.completedAt)
      }
    }
    times.sort((a, b) => a - b)
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1]
      if (gap > 0 && gap < MAX_REST) {
        restSum += gap
        restCount++
      }
    }
  }
  return {
    sets,
    reps,
    exercises: exercises.size,
    volume: Math.round(volume),
    durationMs,
    avgRestMs: restCount ? restSum / restCount : undefined,
  }
}

export function sessionsOnDay(sessions: Session[], day: number): Session[] {
  const from = startOfDay(day)
  return sessions.filter((s) => s.startedAt >= from && s.startedAt < addDays(from, 1))
}

export interface StreakInfo {
  current: number
  best: number
  thisWeek: number
  goal: number
}

/** Consecutive weeks hitting the workout goal. The current week never breaks the streak while in progress. */
export function weeklyStreak(sessions: Session[], goal: number, now: number): StreakInfo {
  const perWeek = new Map<number, number>()
  for (const s of sessions) {
    const w = startOfWeek(s.startedAt)
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1)
  }
  const thisWeekStart = startOfWeek(now)
  const thisWeek = perWeek.get(thisWeekStart) ?? 0

  let current = thisWeek >= goal ? 1 : 0
  for (let w = addDays(thisWeekStart, -7); (perWeek.get(w) ?? 0) >= goal; w = addDays(w, -7)) current++

  let best = 0
  let run = 0
  if (perWeek.size) {
    const first = Math.min(...perWeek.keys())
    for (let w = first; w <= thisWeekStart; w = addDays(w, 7)) {
      run = (perWeek.get(w) ?? 0) >= goal ? run + 1 : 0
      best = Math.max(best, run)
    }
  }
  return { current, best: Math.max(best, current), thisWeek, goal }
}

export type Metric = 'sets' | 'reps' | 'exercises' | 'volume' | 'duration' | 'rest'

export const METRIC_LABEL: Record<Metric, string> = {
  sets: 'Sets',
  reps: 'Repetitions',
  exercises: 'Exercises',
  volume: 'Volume',
  duration: 'Duration',
  rest: 'Avg Rest',
}

export function metricValue(sum: SessionSummary, m: Metric): number {
  switch (m) {
    case 'sets':
      return sum.sets
    case 'reps':
      return sum.reps
    case 'exercises':
      return sum.exercises
    case 'volume':
      return sum.volume
    case 'duration':
      return sum.durationMs / 60000
    case 'rest':
      return (sum.avgRestMs ?? 0) / 1000
  }
}

export interface SeriesPoint {
  start: number
  value: number
}

/** Metric totals bucketed per week (or per day), oldest first. */
export function series(sessions: Session[], m: Metric, buckets: number, unit: 'week' | 'day', now: number): SeriesPoint[] {
  const step = unit === 'week' ? 7 : 1
  const anchor = unit === 'week' ? startOfWeek(now) : startOfDay(now)
  return Array.from({ length: buckets }, (_, i) => {
    const start = addDays(anchor, -step * (buckets - 1 - i))
    const end = addDays(start, step)
    const inRange = sessions.filter((s) => s.startedAt >= start && s.startedAt < end)
    return { start, value: metricValue(summarize(inRange), m) }
  })
}

export interface ExerciseBest {
  e1rm: number
  weight: number
  reps: number
  at: number
}

export function exerciseHistory(sessions: Session[], exerciseId: string): Array<{ session: Session; best: ExerciseBest; sets: number }> {
  return sessions
    .map((session) => {
      let best: ExerciseBest | undefined
      let sets = 0
      for (const ex of session.exercises) {
        if (ex.exerciseId !== exerciseId) continue
        for (const set of ex.sets) {
          if (!set.done || set.warmup) continue
          sets++
          const v = e1rm(load(set), set.reps)
          if (!best || v > best.e1rm || (v === best.e1rm && set.reps > best.reps)) {
            best = { e1rm: v, weight: set.weight, reps: set.reps, at: set.completedAt ?? session.startedAt }
          }
        }
      }
      return best ? { session, best, sets } : undefined
    })
    .filter((x): x is { session: Session; best: ExerciseBest; sets: number } => !!x)
    .sort((a, b) => a.session.startedAt - b.session.startedAt)
}

/** Exercise ids where this session beat every earlier session's best e1RM. */
export function sessionPRs(session: Session, all: Session[]): string[] {
  const earlier = all.filter((s) => s.startedAt < session.startedAt)
  const prs: string[] = []
  for (const ex of session.exercises) {
    const prev = Math.max(
      0,
      ...completedSets(earlier)
        .filter((c) => c.exerciseId === ex.exerciseId && !c.set.warmup)
        .map((c) => e1rm(load(c.set), c.set.reps)),
    )
    const now = Math.max(0, ...ex.sets.filter((s) => s.done && !s.warmup).map((s) => e1rm(load(s), s.reps)))
    if (now > 0 && prev > 0 && now > prev && !prs.includes(ex.exerciseId)) prs.push(ex.exerciseId)
  }
  return prs
}

/** Last completed working sets for an exercise (no warm-ups or drop sets), used as "previous" hints in the logger. */
export function previousSets(sessions: Session[], exerciseId: string, before: number): Array<{ weight: number; reps: number; effort?: SetEntry['effort'] }> {
  const s = [...sessions]
    .filter((x) => x.startedAt < before)
    .sort((a, b) => b.startedAt - a.startedAt)
    .find((x) => x.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some((st) => st.done)))
  if (!s) return []
  return s.exercises
    .filter((e) => e.exerciseId === exerciseId)
    .flatMap((e) => e.sets.filter((st) => st.done && isWorking(st)).map((st) => ({ weight: st.weight, reps: st.reps, effort: st.effort })))
}

const isWorking = (s: SetEntry): boolean => !s.warmup && s.tag !== 'drop'

/** What row `i` did last time: working set 2 matches working set 2, however many warm-ups or drops sit above it. */
export function previousAt<T>(previous: T[] | undefined, sets: SetEntry[], i: number): T | undefined {
  if (!sets[i] || !isWorking(sets[i])) return undefined
  return previous?.[sets.slice(0, i).filter(isWorking).length]
}

export { DAY }
