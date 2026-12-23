import { describe, expect, it } from 'vitest'
import {
  addDropSet,
  addSet,
  addSupersetSet,
  dropWeight,
  editSetCatchUp,
  hasFollowUp,
  linkSuperset,
  nextSet,
  ownSets,
  pairedSets,
  partnerIndex,
  removeExercise,
  removeSet,
  unlinkSuperset,
} from './setChains'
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

describe('pairing two exercises', () => {
  const plan = (): Session => ({
    id: 's',
    name: 'Upper',
    startedAt: 0,
    exercises: [
      { id: 'bench', exerciseId: 'bench-press', sets: ['b1', 'b2'].map((id) => ({ id, weight: 60, reps: 8, done: false })) },
      { id: 'curl', exerciseId: 'curl', sets: [{ id: 'c1', weight: 12, reps: 12, done: false }] },
      { id: 'row', exerciseId: 'seated-row', sets: ['r1', 'r2', 'r3'].map((id) => ({ id, weight: 50, reps: 10, done: false })) },
    ],
  })
  const done = (s: Session, id: string): Session => ({
    ...s,
    exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => (x.id === id ? { ...x, done: true } : x)) })),
  })
  const ids = (s: Session) => s.exercises.map((e) => e.id)

  it('pairs set by set, moves the partner next to it and leaves extra sets on its own card', () => {
    const s = linkSuperset(plan(), 'bench', 'seated-row')
    expect(ids(s)).toEqual(['bench', 'row', 'curl'])
    expect(s.exercises[1].sets.map((x) => x.pairedWith)).toEqual(['b1', 'b2', undefined])
    expect(ownSets(s.exercises[1])).toHaveLength(1)
  })
  it('plans sets for a partner that is not in the workout yet', () => {
    const s = linkSuperset(plan(), 'bench', 'dips', (n) => Array.from({ length: n }, () => ({ weight: 5, reps: 9 })))
    expect(s.exercises[1]).toMatchObject({ exerciseId: 'dips', supersetOf: 'bench' })
    expect(s.exercises[1].sets.map((x) => [x.weight, x.reps, x.pairedWith])).toEqual([
      [5, 9, 'b1'],
      [5, 9, 'b2'],
    ])
  })
  it('refuses itself and exercises already in a superset', () => {
    const s = linkSuperset(plan(), 'bench', 'seated-row')
    expect(linkSuperset(s, 'bench', 'bench-press')).toBe(s)
    expect(linkSuperset(s, 'curl', 'seated-row')).toBe(s)
    expect(linkSuperset(s, 'curl', 'bench-press')).toBe(s)
    expect(linkSuperset(s, 'row', 'curl')).toBe(s)
  })
  it('goes set, partner, next set', () => {
    let s = linkSuperset(plan(), 'bench', 'seated-row')
    const order: string[] = []
    for (let n = nextSet(s); n; n = nextSet(s)) {
      const id = n.ex.sets[n.i].id
      order.push(id)
      s = done(s, id)
    }
    expect(order).toEqual(['b1', 'r1', 'b2', 'r2', 'r3', 'c1'])
  })
  it('unpairing gives every set back', () => {
    const s = unlinkSuperset(linkSuperset(plan(), 'bench', 'seated-row'), 'bench')
    expect(ownSets(s.exercises[1])).toHaveLength(3)
    expect(s.exercises[0].supersetWith).toBeUndefined()
  })
  it('Add Set adds a whole round', () => {
    const s = addSet(linkSuperset(plan(), 'bench', 'seated-row'), 'bench')
    const added = s.exercises[0].sets.at(-1)!
    expect(s.exercises[0].sets).toHaveLength(3)
    expect(pairedSets(s, added.id).map((p) => p.ex.id)).toEqual(['row'])
    expect(addSet(plan(), 'bench').exercises[1].sets).toHaveLength(1) // no superset: nothing else changes
  })
  it('deleting a set takes its planned partner along but never a finished one', () => {
    const s = linkSuperset(plan(), 'bench', 'seated-row')
    expect(removeSet(s, 'bench', 'b1').exercises[1].sets.map((x) => x.id)).toEqual(['r2', 'r3'])
    const kept = removeSet(done(s, 'r1'), 'bench', 'b1').exercises[1]
    expect(ownSets(kept).map(({ set }) => set.id)).toEqual(['r1', 'r3'])
  })
  it('removing one exercise keeps the other with all its sets', () => {
    const s = linkSuperset(plan(), 'bench', 'seated-row')
    const noBench = removeExercise(s, 'bench')
    expect(ids(noBench)).toEqual(['row', 'curl'])
    expect(ownSets(noBench.exercises[0])).toHaveLength(3)
    const noRow = removeExercise(s, 'row')
    expect(ids(noRow)).toEqual(['bench', 'curl'])
    expect(noRow.exercises[0].supersetWith).toBeUndefined()
  })
  it('finds a planned partner in a routine, and ignores one that was removed', () => {
    const list = [
      { exerciseId: 'a', sets: 3, reps: 10, supersetWith: 'c' },
      { exerciseId: 'b', sets: 3, reps: 10, supersetWith: 'gone' },
      { exerciseId: 'c', sets: 3, reps: 10 },
    ]
    expect([0, 1, 2].map((i) => partnerIndex(list, i))).toEqual([2, -1, -1])
  })
})
