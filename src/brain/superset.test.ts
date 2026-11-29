import { describe, expect, it } from 'vitest'
import { supersetPicks } from './superset'
import { DEFAULT_EXERCISES } from '../data/exercises'
import type { Session } from '../types'

const ex = (id: string) => {
  const e = DEFAULT_EXERCISES.find((x) => x.id === id)
  if (!e) throw new Error(`missing ${id}`)
  return e
}
const musclesOf = (id: string) => ex(id).primary

describe('superset picks', () => {
  it('pairs bench press with back work, never another chest press', () => {
    const picks = supersetPicks(ex('bench-press'), DEFAULT_EXERCISES)
    expect(picks.length).toBeGreaterThanOrEqual(3)
    for (const p of picks.slice(0, 3)) expect(musclesOf(p.id)).toContain('upper-back')
    expect(picks.some((p) => musclesOf(p.id).includes('chest'))).toBe(false)
    expect(picks[0].reason).toMatch(/Opposite muscles/)
  })

  it('pairs a biceps curl with triceps', () => {
    const curl = DEFAULT_EXERCISES.find((e) => e.primary.includes('biceps'))!
    const picks = supersetPicks(curl, DEFAULT_EXERCISES)
    expect(musclesOf(picks[0].id)).toContain('triceps')
  })

  it('puts what you have paired before first, then what is already in the workout', () => {
    const bench = ex('bench-press')
    const partner = DEFAULT_EXERCISES.find((e) => e.primary.includes('biceps'))! // not an antagonist, still wins
    const history: Session[] = [
      {
        id: 's',
        name: 'Upper',
        startedAt: 0,
        endedAt: 1,
        exercises: [
          { id: 'a', exerciseId: bench.id, sets: [{ id: 'b1', weight: 60, reps: 8, done: true }] },
          { id: 'b', exerciseId: partner.id, sets: [{ id: 'p1', weight: 10, reps: 12, done: true, pairedWith: 'b1' }] },
        ],
      },
    ]
    const row = ex('seated-cable-row')
    const picks = supersetPicks(bench, DEFAULT_EXERCISES, { sessions: history, inWorkout: [row.id] })
    expect(picks[0]).toEqual({ id: partner.id, reason: 'You’ve paired these before' })
    expect(picks[1].id).toBe(row.id)
    expect(picks[1].reason).toMatch(/in this workout/)
  })
})
