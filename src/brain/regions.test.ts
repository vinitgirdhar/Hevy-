import { describe, expect, it } from 'vitest'
import { exercisesFor, regionShares, regionSplit } from './regions'
import { DEFAULT_EXERCISES, STAPLE_IDS } from '../data/exercises'
import type { Session } from '../types'

const ex = (name: string) => ({ name })

describe('muscle regions', () => {
  it('splits chest work by angle', () => {
    expect(regionSplit('chest', ex('Incline Dumbbell Press'))?.upper).toBe(0.7)
    expect(regionSplit('chest', ex('Decline Bench Press'))?.lower).toBe(0.7)
    expect(regionSplit('chest', ex('Dips'))?.lower).toBe(0.7)
    expect(regionSplit('chest', ex('Bench Press'))?.mid).toBe(0.6)
    // body angle flips it for push-ups
    expect(regionSplit('chest', ex('Incline Push Up'))?.lower).toBe(0.7)
    expect(regionSplit('chest', ex('Decline Push Up'))?.upper).toBe(0.7)
  })
  it('splits shoulders and back', () => {
    expect(regionSplit('deltoids', ex('Lateral Raise'))?.side).toBe(0.85)
    expect(regionSplit('deltoids', ex('Face Pull'))?.rear).toBe(0.85)
    expect(regionSplit('deltoids', ex('Overhead Press'))?.front).toBe(0.7)
    expect(regionSplit('upper-back', ex('Lat Pulldown'))?.lats).toBe(0.75)
    expect(regionSplit('upper-back', ex('Seated Cable Row'))?.mid).toBe(0.6)
    expect(regionSplit('abs', ex('Hanging Leg Raise'))?.lower).toBe(0.8)
    expect(regionSplit('quadriceps', ex('Squat'))).toBeNull()
  })
  it('adds up the last four weeks', () => {
    const byId = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
    const t = Date.now()
    const s: Session = {
      id: 's',
      name: 'Push',
      startedAt: t - 864e5,
      exercises: [{ id: 'a', exerciseId: 'incline-db-press', sets: [1, 2, 3].map((i) => ({ id: `x${i}`, weight: 20, reps: 10, done: true })) }],
    }
    const r = regionShares('chest', [s], byId, t)!
    expect(r.find((x) => x.id === 'upper')!.share).toBeCloseTo(0.7)
    expect(r.find((x) => x.id === 'lower')!.sets).toBe(0)
  })
  it('suggests exercises for a neglected part', () => {
    const lower = exercisesFor('chest', 'lower', DEFAULT_EXERCISES, STAPLE_IDS).map((e) => e.name)
    expect(lower.length).toBeGreaterThan(0)
    expect(lower.some((n) => /dip|decline/i.test(n))).toBe(true)
  })
})
