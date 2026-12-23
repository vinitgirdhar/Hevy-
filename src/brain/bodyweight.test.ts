import { describe, expect, it } from 'vitest'
import { bodyweightShare, load, restampBodyweight, stampBodyweight } from './bodyweight'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { summarize, sessionPRs } from './stats'
import type { Exercise, Session } from '../types'

const bw = (name: string) => bodyweightShare({ name, equipment: 'bodyweight' })

describe('bodyweight share', () => {
  it('uses the biomechanics fractions', () => {
    expect(bw('Pull Up')).toBe(1)
    expect(bw('Chin-Up')).toBe(1)
    expect(bw('Dips')).toBe(0.95)
    expect(bw('Push Up')).toBe(0.64)
    expect(bw('Incline Push Up')).toBe(0.5)
    expect(bw('Decline Push Up')).toBe(0.7)
    expect(bw('Bodyweight Squat')).toBe(0.85)
  })
  it('leaves holds, conditioning and loaded kit at 0', () => {
    expect(bw('Plank')).toBe(0)
    expect(bw('Burpee')).toBe(0)
    expect(bodyweightShare({ name: 'Pull Up', equipment: 'machine' })).toBe(0)
  })
  it('covers the common bodyweight lifts in the library', () => {
    const pullUp = DEFAULT_EXERCISES.find((e) => e.id === 'pull-up')!
    expect(bodyweightShare(pullUp)).toBe(1)
  })
})

describe('load and volume', () => {
  const pullUp: Exercise = { id: 'pu', name: 'Pull Up', equipment: 'bodyweight', primary: ['upper-back'], secondary: [] }
  const session = (id: string, at: number, weight: number, reps: number): Session => ({
    id,
    name: 'Pull',
    startedAt: at,
    endedAt: at + 1,
    exercises: [{ id: 'e' + id, exerciseId: 'pu', sets: [{ id: 's' + id, weight, reps, done: true }] }],
  })

  it('stamps body weight on done sets once, and volume counts it', () => {
    const s = stampBodyweight(session('a', 0, 0, 10), { pu: pullUp }, 80)
    expect(s.exercises[0].sets[0].bw).toBe(80)
    expect(load(s.exercises[0].sets[0])).toBe(80)
    expect(summarize([s]).volume).toBe(800)
    // already stamped: untouched even if body weight changes later
    expect(stampBodyweight(s, { pu: pullUp }, 90)).toBe(s)
  })

  it('adds belt weight on top, and a heavier set is a PR', () => {
    const plain = stampBodyweight(session('a', 0, 0, 8), { pu: pullUp }, 80)
    const weighted = stampBodyweight(session('b', 10, 10, 8), { pu: pullUp }, 80)
    expect(summarize([weighted]).volume).toBe(720)
    expect(sessionPRs(weighted, [plain, weighted])).toEqual(['pu'])
  })

  it('without a body weight on file, nothing changes', () => {
    const s = session('a', 0, 0, 10)
    expect(stampBodyweight(s, { pu: pullUp }, undefined)).toBe(s)
  })
})

describe('changing the type of an exercise', () => {
  const ex = (patch: Partial<Exercise>): Exercise => ({ id: 'x', name: 'Archer Thing', primary: [], secondary: [], equipment: 'other', ...patch })
  const log = (bw?: number): Session => ({
    id: 's',
    name: 'A',
    startedAt: 0,
    exercises: [{ id: 'e', exerciseId: 'x', sets: [{ id: '1', weight: 0, reps: 10, done: true, bw }] }],
  })
  const bwAfter = (s: Session) => s.exercises[0].sets[0].bw

  it('uses the share set by hand over the name', () => {
    expect(bodyweightShare(ex({ equipment: 'bodyweight', bwShare: 0.65 }))).toBe(0.65)
    expect(bodyweightShare({ name: 'Pull Up', equipment: 'bodyweight', bwShare: 0 })).toBe(0)
    expect(bodyweightShare(ex({ equipment: 'barbell', bwShare: 0.65 }))).toBe(0)
  })
  it('weighted to bodyweight counts body weight in past sets, and back again removes it', () => {
    const bwEx = ex({ equipment: 'bodyweight', bwShare: 1 })
    const s = restampBodyweight(log(), ex({}), bwEx, 80)
    expect(bwAfter(s)).toBe(80)
    expect(bwAfter(restampBodyweight(s, bwEx, ex({}), 80))).toBeUndefined()
  })
  it('a new share scales what was recorded, not what you weigh today', () => {
    const s = restampBodyweight(log(70), ex({ equipment: 'bodyweight', bwShare: 1 }), ex({ equipment: 'bodyweight', bwShare: 0.5 }), 90)
    expect(bwAfter(s)).toBe(35)
  })
})
