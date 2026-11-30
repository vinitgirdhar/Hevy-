import type { Session } from '../types'
import type { DayGroup } from './history'
import { groupByDay, loggedSets } from './history'
import { e1rm } from './recovery'
import { load } from './bodyweight'

/** What an exercise's progress chart can plot, one point per training day. */
export type ProgressMetric = 'heaviest' | 'e1rm' | 'bestSet' | 'volume' | 'reps'
export type ProgressRange = '3m' | '6m' | '1y' | 'all'

export const PROGRESS_METRICS: Array<{ id: ProgressMetric; label: string; kind: 'weight' | 'volume' | 'count' }> = [
  { id: 'heaviest', label: 'Heaviest weight', kind: 'weight' },
  { id: 'e1rm', label: 'One rep max', kind: 'weight' },
  { id: 'bestSet', label: 'Best set volume', kind: 'volume' },
  { id: 'volume', label: 'Session volume', kind: 'volume' },
  { id: 'reps', label: 'Total reps', kind: 'count' },
]

export interface ProgressPoint {
  t: number
  v: number
}

const MONTHS: Record<Exclude<ProgressRange, 'all'>, number> = { '3m': 3, '6m': 6, '1y': 12 }

/** Value of one training day for a metric (working sets only; body weight counts on bodyweight moves). */
export function dayValue(d: DayGroup, m: ProgressMetric): number {
  const working = d.sets.map((l) => l.set).filter((s) => !s.warmup)
  // heaviest also works for to-failure lifts (weight, an effort level and no rep count)
  if (m === 'heaviest') return Math.max(0, ...working.map(load))
  const sets = working.filter((s) => s.reps > 0)
  if (!sets.length) return 0
  switch (m) {
    case 'e1rm':
      return Math.max(...sets.map((s) => e1rm(load(s), s.reps)))
    case 'bestSet':
      return Math.max(...sets.map((s) => load(s) * s.reps))
    case 'volume':
      return d.volume
    case 'reps':
      return sets.reduce((a, s) => a + s.reps, 0)
  }
}

/** One point per training day in the range, oldest first; days with nothing to plot are skipped. */
export function progressSeries(days: DayGroup[], m: ProgressMetric, range: ProgressRange, now: number): ProgressPoint[] {
  let from = -Infinity
  if (range !== 'all') {
    const d = new Date(now)
    d.setMonth(d.getMonth() - MONTHS[range])
    from = d.getTime()
  }
  return days
    .filter((d) => d.day >= from)
    .map((d) => ({ t: d.day, v: dayValue(d, m) }))
    .filter((p) => p.v > 0)
}

/** Metrics this exercise actually has data for (a to-failure lift has no reps, so no 1RM or reps chart). */
export function availableMetrics(days: DayGroup[]): ProgressMetric[] {
  return PROGRESS_METRICS.map((x) => x.id).filter((m) => days.some((d) => dayValue(d, m) > 0))
}

export interface LiftTrend {
  exerciseId: string
  points: ProgressPoint[]
  /** latest estimated 1RM (or best set volume for bodyweight-only history) */
  latest: number
  /** change vs the first point in the window, as a fraction (0.08 = +8%) */
  change: number
  metric: ProgressMetric
}

/**
 * The lifts worth showing on Today: the exercises you trained on the most days in the last 90 days
 * (at least two days, so there's a trend), with their e1RM trend.
 */
export function topLifts(sessions: Session[], now: number, limit = 4): LiftTrend[] {
  const since = now - 90 * 864e5
  const daysPer = new Map<string, Set<number>>()
  for (const s of sessions) {
    if (s.startedAt < since) continue
    for (const e of s.exercises) {
      if (!e.sets.some((x) => x.done && !x.warmup && x.reps > 0)) continue
      const set = daysPer.get(e.exerciseId) ?? new Set<number>()
      set.add(new Date(s.startedAt).setHours(0, 0, 0, 0))
      daysPer.set(e.exerciseId, set)
    }
  }
  return [...daysPer.entries()]
    .filter(([, d]) => d.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, limit)
    .map(([exerciseId]) => {
      const days = groupByDay(loggedSets(sessions, exerciseId)).filter((d) => d.day >= since)
      const metric: ProgressMetric = days.some((d) => dayValue(d, 'e1rm') > 0) ? 'e1rm' : 'reps'
      const points = days.map((d) => ({ t: d.day, v: dayValue(d, metric) })).filter((p) => p.v > 0)
      const first = points[0]?.v ?? 0
      const latest = points[points.length - 1]?.v ?? 0
      return { exerciseId, points, latest, change: first ? (latest - first) / first : 0, metric }
    })
    .filter((x) => x.points.length >= 2)
}
