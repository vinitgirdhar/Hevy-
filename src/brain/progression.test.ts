import { describe, expect, it } from 'vitest'
import { plannedSets, repRange, suggest, weightStep } from './progression'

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
})
