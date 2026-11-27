import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { editSessionSet, removeSessionSet } from './setOps'
import { groupByDay, loggedSets } from '../brain/history'

const T = new Date('2026-11-20T18:00:00').getTime()
const sess = (): Session => ({
  id: 's1',
  name: 'Push',
  startedAt: T,
  endedAt: T + 3600e3,
  exercises: [
    {
      id: 'e1',
      exerciseId: 'bench-press',
      sets: [
        { id: 'a', weight: 60, reps: 8, done: true, completedAt: T + 60e3 },
        { id: 'b', weight: 70, reps: 6, done: true, completedAt: T + 240e3 },
      ],
    },
  ],
})

describe('set editing', () => {
  it('edits a set in place', () => {
    const out = editSessionSet(sess(), 'a', { reps: 10, note: 'easy' }, undefined, true)
    expect(out.exercises[0].sets[0]).toMatchObject({ reps: 10, note: 'easy', weight: 60 })
  })

  it('moves a set to another exercise and drops the emptied one', () => {
    let s = editSessionSet(sess(), 'a', {}, 'incline-bench-press', true)
    s = editSessionSet(s, 'b', {}, 'incline-bench-press', true)
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(['incline-bench-press'])
    expect(s.exercises[0].sets).toHaveLength(2)
  })

  it('widens the session window when a set is moved earlier', () => {
    const out = editSessionSet(sess(), 'a', { completedAt: T - 3600e3 }, undefined, true)
    expect(out.startedAt).toBe(T - 3600e3)
  })

  it('removes a set', () => {
    expect(removeSessionSet(sess(), 'b', true).exercises[0].sets.map((x) => x.id)).toEqual(['a'])
  })
})

describe('exercise history', () => {
  it('flags running PRs and groups by day', () => {
    const logged = loggedSets([sess()], 'bench-press')
    // first day sets the baseline: no trophies yet
    expect(logged.map((l) => l.pr)).toEqual([false, false])
    const days = groupByDay(logged)
    expect(days).toHaveLength(1)
    expect(days[0].volume).toBe(60 * 8 + 70 * 6)
    expect(days[0].volumePR).toBe(false)
  })

  it('flags a PR on a later day only when it beats the earlier best', () => {
    const later: Session = {
      ...sess(),
      id: 's2',
      startedAt: T + 2 * 864e5,
      exercises: [{ id: 'e2', exerciseId: 'bench-press', sets: [
        { id: 'c', weight: 70, reps: 6, done: true, completedAt: T + 2 * 864e5 },
        { id: 'd', weight: 75, reps: 6, done: true, completedAt: T + 2 * 864e5 + 60e3 },
      ] }],
    }
    const prs = loggedSets([sess(), later], 'bench-press').map((l) => l.pr)
    expect(prs).toEqual([false, false, false, true])
  })
})
