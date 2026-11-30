import { describe, expect, it } from 'vitest'
import { addDropSet, addSupersetSet, dropWeight, editSetCatchUp, hasFollowUp, ownSets, pairedSets } from './setChains'
import type { Session } from '../types'

const base = (): Session => ({
  id: 's',
  name: 'Upper',
  startedAt: 0,
  exercises: [
    {
      id: 'bench',
      exerciseId: 'bench-press',
      sets: [
        { id: 'b1', weight: 60, reps: 8, done: true },
        { id: 'b2', weight: 60, reps: 8, done: false },
      ],
    },
    { id: 'row', exerciseId: 'seated-row', sets: [{ id: 'r1', weight: 50, reps: 10, done: false }] },
  ],
})

describe('drop sets', () => {
  it('rounds ~80% to the plate step', () => {
    expect(dropWeight(60, 1)).toBe(48)
    expect(dropWeight(0, 1)).toBe(0)
  })
  it('goes right after the set, and a second drop chains after the first, lighter again', () => {
    let s = addDropSet(base(), 'bench', 'b1', 1)
    s = addDropSet(s, 'bench', 'b1', 1)
    const sets = s.exercises[0].sets
    expect(sets.map((x) => x.tag ?? 'n')).toEqual(['n', 'drop', 'drop', 'n'])
    expect(sets[1].weight).toBe(48)
    expect(sets[2].weight).toBe(38)
    expect(hasFollowUp(s, s.exercises[0], 0)).toBe(true) // rest waits for the drop
  })
})

describe('supersets', () => {
  it('adds the partner set to an exercise already in the workout, nested by pairedWith', () => {
    const s = addSupersetSet(base(), 'bench', 'b1', 'seated-row')
    const row = s.exercises[1]
    expect(row.sets).toHaveLength(2)
    expect(row.sets[1]).toMatchObject({ pairedWith: 'b1', done: false })
    expect(ownSets(row)).toHaveLength(1) // the partner set isn't drawn in the row card
    expect(pairedSets(s, 'b1')).toHaveLength(1)
    expect(s.exercises[0].supersetWith).toBe('seated-row')
  })
  it('creates a hidden partner exercise right after when it is new, and repeats its numbers', () => {
    let s = addSupersetSet(base(), 'bench', 'b1', 'lat-pulldown', { weight: 40, reps: 12 })
    expect(s.exercises[1]).toMatchObject({ exerciseId: 'lat-pulldown', supersetOf: 'bench' })
    s = addSupersetSet(s, 'bench', 'b2', 'lat-pulldown')
    expect(s.exercises[1].sets.map((x) => [x.pairedWith, x.weight, x.reps])).toEqual([
      ['b1', 40, 12],
      ['b2', 40, 12],
    ])
  })
  it('never pairs an exercise with itself', () => {
    expect(addSupersetSet(base(), 'bench', 'b1', 'bench-press')).toEqual(base())
  })
})

describe('typing into a later set', () => {
  const sets = () => [
    { id: 'a', weight: 60, reps: 10, done: false },
    { id: 'b', weight: 55, reps: 10, done: false },
    { id: 'c', weight: 0, reps: 0, done: false },
    { id: 'd', weight: 50, reps: 10, done: false },
  ]
  const filled = (x: { reps: number }) => x.reps > 0
  it('ticks the filled sets above it', () => {
    const out = editSetCatchUp(sets(), 'd', { weight: 52 }, filled, 7)
    expect(out.map((x) => x.done)).toEqual([true, true, false, false])
    expect(out[0].completedAt).toBe(7)
    expect(out[3].weight).toBe(52)
  })
  it('leaves sets below and the edited set unticked', () => {
    const out = editSetCatchUp(sets(), 'b', { reps: 12 }, filled, 7)
    expect(out.map((x) => x.done)).toEqual([true, false, false, false])
  })
  it('editing a ticked set changes only that set', () => {
    const s = sets().map((x) => (x.id === 'b' ? { ...x, done: true } : x))
    const out = editSetCatchUp(s, 'b', { reps: 8 }, filled, 7)
    expect(out.map((x) => x.done)).toEqual([false, true, false, false])
  })
})
