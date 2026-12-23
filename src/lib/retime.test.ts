import { describe, expect, it } from 'vitest'
import { retime } from './setOps'
import type { Session } from '../types'

const MIN = 60_000
const s: Session = {
  id: 's',
  name: 'Push',
  startedAt: 100 * MIN,
  endedAt: 160 * MIN,
  exercises: [{ id: 'e', exerciseId: 'x', sets: [110, 150].map((m, i) => ({ id: `${i}`, weight: 1, reps: 1, done: true, completedAt: m * MIN })) }],
}
const times = (x: Session) => x.exercises[0].sets.map((y) => y.completedAt! / MIN)

describe('retime', () => {
  it('moves the whole workout, sets included', () => {
    const out = retime(s, 200 * MIN)
    expect(out.endedAt).toBe(260 * MIN)
    expect(times(out)).toEqual([210, 250])
  })
  it('a shorter length keeps every set inside', () => {
    const out = retime(s, s.startedAt, 30)
    expect(out.endedAt).toBe(130 * MIN)
    expect(times(out)).toEqual([110, 130])
  })
  it('changes nothing when nothing was edited', () => {
    expect(retime(s, s.startedAt)).toBe(s)
  })
})
