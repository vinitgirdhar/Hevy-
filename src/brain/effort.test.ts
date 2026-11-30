import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { analyzeMuscles, calibration, setEffort } from './recovery'
import { fmtSet } from '../lib/format'

const ex = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
const T0 = new Date('2026-11-20T18:00:00').getTime()
const lateral = DEFAULT_EXERCISES.find((e) => e.name === 'Dumbbell Lateral Raise' || e.name === 'Lateral Raise')!.id

function raises(effort: 1 | 2 | 3 | 4 | 5, n = 4): Session {
  return {
    id: `s${effort}`,
    name: 'Shoulders',
    startedAt: T0,
    endedAt: T0 + 1800e3,
    exercises: [
      {
        id: 'e',
        exerciseId: lateral,
        sets: Array.from({ length: n }, (_, i) => ({ id: `x${i}`, weight: 10, reps: 0, effort, done: true, completedAt: T0 + i * 60e3 })),
      },
    ],
  }
}

describe('to-failure sets', () => {
  it('uses the logged effort, ignoring reps', () => {
    expect(setEffort({ id: 'a', weight: 10, reps: 0, effort: 5, done: true }, 0)).toBe(1.1)
    expect(setEffort({ id: 'a', weight: 10, reps: 0, effort: 1, done: true }, 0)).toBe(0.6)
    expect(setEffort({ id: 'a', weight: 10, reps: 0, done: true }, 0)).toBe(0)
  })

  it('closer to failure leaves the muscle more fatigued', () => {
    const at = T0 + 3600e3
    const sh = (e: 1 | 5) => analyzeMuscles([raises(e)], ex, at).find((m) => m.id === 'deltoids')!
    expect(sh(5).pct).toBeLessThan(sh(1).pct)
    expect(sh(5).weeklySets).toBe(4)
  })

  it('counts toward calibration and formats', () => {
    expect(calibration([raises(4)]).done).toBe(1)
    expect(fmtSet({ weight: 10, reps: 0, effort: 5 })).toBe('10 kg · Failure')
    expect(fmtSet({ weight: 60, reps: 8 })).toBe('60 kg × 8')
  })
})
