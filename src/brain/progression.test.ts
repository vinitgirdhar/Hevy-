import { describe, expect, it } from 'vitest'
import { microStep, routineSetCount, plannedSets, repRange, stuckWeeks, suggest, weightStep } from './progression'
import type { Session } from '../types'

const s = (weight: number, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }))

describe('double progression', () => {
  it('waits for two sessions', () => {
    expect(suggest([s(40, 10, 9, 8)], 'machine')).toBeUndefined()
  })

  it('adds a rep per set below the top of the range', () => {
    const r = suggest([s(40, 10, 9, 8), s(40, 9, 9, 8)], 'machine')!
    expect(r.kind).toBe('reps')
    expect(r.sets).toEqual(s(40, 11, 10, 9))
  })

  it('caps reps at the top of the range', () => {
    expect(suggest([s(40, 12, 11), s(40, 11, 10)], 'cable')!.sets).toEqual(s(40, 12, 12))
  })

  it('adds weight once every top set hits the top, back to the bottom of the range', () => {
    const r = suggest([s(40, 12, 12, 12), s(40, 11, 11, 10)], 'machine')!
    expect(r.kind).toBe('weight')
    expect(r.sets).toEqual(s(42.5, 8, 8, 8))
  })

  it('suggests a 10% reset after two falling sessions', () => {
    const r = suggest([s(100, 5, 4), s(100, 6, 5), s(100, 7, 6)], 'barbell')!
    expect(r.kind).toBe('reset')
    expect(r.sets[0]).toEqual({ weight: 90, reps: 6 })
  })

  it('bodyweight moves only add reps', () => {
    expect(suggest([s(0, 15, 12), s(0, 14, 12)], 'bodyweight')!.sets).toEqual(s(0, 16, 13))
  })

  it('ranges and steps', () => {
    expect(repRange(5)).toEqual({ low: 3, high: 6 })
    expect(repRange(10)).toEqual({ low: 8, high: 12 })
    expect(weightStep(80, 'barbell')).toBe(5)
    expect(weightStep(8, 'dumbbell')).toBe(1)
  })

  it('plans extra sets from the last suggested set, or defaults without history', () => {
    const r = suggest([s(40, 10, 9), s(40, 9, 9)], 'machine')
    expect(plannedSets(r, 3, 10)).toEqual(s(40, 11, 10, 10))
    expect(plannedSets(undefined, 2, 10)).toEqual(s(0, 10, 10))
  })

  it('pushes a small jump after 2+ weeks stuck at the same weight', () => {
    const r = suggest([s(60, 8, 8), s(60, 8, 7), s(60, 8, 8)], 'machine', 3)!
    expect(r.kind).toBe('weight')
    expect(r.sets).toEqual(s(61.5, 8, 8))
    expect(r.detail).toContain('stuck 3 wk')
    expect([microStep(20), microStep(60), microStep(140)]).toEqual([0.5, 1.5, 2.5])
  })

  it('counts stuck weeks only while weight and strength stand still', () => {
    const day = 864e5
    const sess = (d: number, w: number, r: number): Session => ({
      id: `s${d}`,
      name: 'x',
      startedAt: d * day,
      endedAt: d * day,
      exercises: [{ id: 'e', exerciseId: 'b', sets: [{ id: 'k', weight: w, reps: r, done: true }] }],
    })
    const flat = [sess(0, 60, 8), sess(7, 60, 8), sess(14, 60, 8), sess(21, 60, 8)]
    expect(stuckWeeks(flat, 'b', 99 * day)).toBe(3)
    expect(stuckWeeks([...flat.slice(0, 3), sess(21, 60, 11)], 'b', 99 * day)).toBe(0) // reps still climbing
    expect(stuckWeeks([sess(0, 60, 8), sess(7, 62.5, 8), sess(14, 62.5, 8)], 'b', 99 * day)).toBe(0) // only 2 at this weight
  })

  it('lays out as many sets as you did last time in this routine', () => {
    const done = (n: number, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, weight: 50, reps: 8, done: true, ...extra }))
    const ses = (routineId: string, sets: Session['exercises'][number]['sets']): Session => ({
      id: routineId + sets.length,
      name: 'r',
      routineId,
      startedAt: 1,
      exercises: [{ id: 'e', exerciseId: 'b', sets }],
    })
    expect(routineSetCount([], 'r1', 'b', 3)).toBe(3)
    expect(routineSetCount([ses('r1', done(2))], 'r1', 'b', 3)).toBe(2)
    expect(routineSetCount([ses('r1', [...done(2), ...done(1, { warmup: true }), ...done(1, { tag: 'drop' })])], 'r1', 'b', 3)).toBe(2)
    expect(routineSetCount([ses('r2', done(2))], 'r1', 'b', 3)).toBe(3)
    expect(routineSetCount([ses('r1', done(4))], undefined, 'b', 3)).toBe(3)
  })
})
