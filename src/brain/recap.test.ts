import { describe, expect, it } from 'vitest'
import { workoutRecap } from './recap'
import type { Exercise, Session } from '../types'

const ex: Record<string, Exercise> = {
  pu: { id: 'pu', name: 'Pull Up', primary: ['upper-back'], secondary: ['biceps'], equipment: 'bodyweight' } as Exercise,
  curl: { id: 'curl', name: 'Curl', primary: ['biceps'], secondary: [], equipment: 'dumbbell' } as Exercise,
}
const sess = (id: string, t: number, sets: Array<[string, number, number, number?]>): Session => ({
  id,
  name: 'Pull',
  routineId: 'r1',
  startedAt: t,
  endedAt: t + 1000,
  exercises: sets.map(([exerciseId, weight, reps, bw], i) => ({
    id: `${id}-${i}`,
    exerciseId,
    sets: [{ id: `${id}-s${i}`, weight, reps, bw, done: true }],
  })),
})

describe('workout recap', () => {
  it('compares against the last time the same workout was done', () => {
    const a = sess('a', 1, [['curl', 10, 10]]) // 100 volume
    const b = sess('b', 2, [
      ['curl', 10, 10],
      ['curl', 10, 10],
    ]) // 200 volume
    const r = workoutRecap(b, [a, b], ex)
    expect(r.volume.ratio).toBe(2)
    expect(r.sets.ratio).toBe(2)
    expect(r.nth).toBe(2)
  })
  it('first time has nothing to compare', () => {
    const a = sess('a', 1, [['curl', 10, 10]])
    expect(workoutRecap(a, [a], ex).volume.ratio).toBeNull()
  })
  it('counts body weight in the best set and ranks muscles', () => {
    const a = sess('a', 1, [
      ['pu', 0, 7, 80],
      ['curl', 10, 10],
    ])
    const r = workoutRecap(a, [a], ex)
    expect(r.best?.exerciseId).toBe('pu')
    expect(r.best!.e1rm).toBeGreaterThan(80)
    expect(r.muscles[0].name).toBe('Biceps') // curl 1 + pull-up ½
    expect(r.muscles[0].today).toBe(1.5)
    expect(r.muscles[0].readyAt).toBeGreaterThanOrEqual(a.endedAt!)
  })
  it('adds up the same week before this workout', () => {
    const day = 864e5
    const mon = new Date(2026, 10, 30).getTime() // a Monday
    const a = sess('a', mon, [['curl', 10, 10]])
    const b = sess('b', mon + 2 * day, [['curl', 10, 10]])
    const r = workoutRecap(b, [a, b], ex)
    expect(r.muscles[0].weekBefore).toBe(1)
  })
  it('knows last time and the best before, per exercise', () => {
    const a = sess('a', 1, [['curl', 20, 10]])
    const b = sess('b', 2, [['curl', 10, 10]])
    const c = sess('c', 3, [['curl', 15, 10]])
    const h = workoutRecap(c, [a, b, c], ex).history.curl
    expect(h.lastTop).toBeCloseTo(10 * (1 + 10 / 30))
    expect(h.bestBefore).toBeCloseTo(20 * (1 + 10 / 30))
  })
})
