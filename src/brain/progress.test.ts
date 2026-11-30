import { describe, expect, it } from 'vitest'
import { availableMetrics, dayValue, progressSeries, topLifts } from './progress'
import { groupByDay, loggedSets } from './history'
import type { Session } from '../types'

const DAY = 864e5
const NOW = new Date(2026, 10, 30, 12).getTime()

const workout = (i: number, daysAgo: number, sets: Array<[number, number, boolean?]>, ex = 'bench'): Session => {
  const at = NOW - daysAgo * DAY
  return {
    id: `s${i}`,
    name: 'W',
    startedAt: at,
    endedAt: at + 3600e3,
    exercises: [
      {
        id: `e${i}`,
        exerciseId: ex,
        sets: sets.map(([weight, reps, warmup], j) => ({ id: `x${i}${j}`, weight, reps, warmup, done: true, completedAt: at + j * 1000 })),
      },
    ],
  }
}

const sessions = [
  workout(1, 60, [
    [20, 10, true],
    [60, 8],
    [60, 8],
  ]),
  workout(2, 30, [
    [62.5, 8],
    [62.5, 7],
  ]),
  workout(3, 2, [
    [65, 8],
    [70, 3],
  ]),
]
const days = groupByDay(loggedSets(sessions, 'bench'))

describe('exercise progress', () => {
  it('computes each metric per day from working sets only', () => {
    const d = days[0]
    expect(dayValue(d, 'heaviest')).toBe(60) // the 20 kg warm-up is ignored
    expect(dayValue(d, 'bestSet')).toBe(480)
    expect(dayValue(d, 'reps')).toBe(16)
    expect(dayValue(days[2], 'heaviest')).toBe(70)
  })

  it('cuts the series to the range', () => {
    expect(progressSeries(days, 'heaviest', 'all', NOW)).toHaveLength(3)
    expect(progressSeries(days, 'heaviest', '3m', NOW)).toHaveLength(3)
    const old = groupByDay(loggedSets([workout(9, 200, [[50, 5]]), ...sessions], 'bench'))
    expect(progressSeries(old, 'heaviest', '3m', NOW)).toHaveLength(3)
    expect(progressSeries(old, 'heaviest', '1y', NOW)).toHaveLength(4)
  })

  it('offers only metrics with data', () => {
    const effortOnly = groupByDay(loggedSets([workout(1, 1, [[10, 0]])], 'bench'))
    expect(availableMetrics(effortOnly)).toEqual(['heaviest']) // to-failure: weight yes, reps no
    expect(availableMetrics(days)).toEqual(['heaviest', 'e1rm', 'bestSet', 'volume', 'reps'])
  })

  it('picks the most trained lifts for Today with their e1RM change', () => {
    const lifts = topLifts([...sessions, workout(7, 5, [[100, 5]], 'squat')], NOW)
    expect(lifts.map((l) => l.exerciseId)).toEqual(['bench']) // squat has one day only: no trend yet
    expect(lifts[0].metric).toBe('e1rm')
    expect(lifts[0].change).toBeGreaterThan(0)
  })
})
