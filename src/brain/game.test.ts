import { describe, expect, it } from 'vitest'
import type { Exercise, Session, SetEntry } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { demoSessions, starterRoutines } from '../data/seed'
import { earnedBy, levelAt, likeLifting, playerGame, xpFor } from './game'
import { addDays, previousAt, previousSets, sessionPRs, startOfWeek } from './stats'
import { suggestFor } from './progression'

const EX: Record<string, Exercise> = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
const NOW = new Date(2026, 11, 24, 18).getTime()
let n = 0
const set = (weight: number, reps: number, more: Partial<SetEntry> = {}): SetEntry => ({ id: `x${n++}`, weight, reps, done: true, ...more })
const workout = (at: number, exerciseId: string, sets: SetEntry[], more: Partial<Session> = {}): Session => ({
  id: `s${n++}`,
  name: 'W',
  startedAt: at,
  endedAt: at + 36e5,
  exercises: [{ id: `e${n++}`, exerciseId, sets }],
  ...more,
})

describe('levels', () => {
  it('lands exactly on every threshold', () => {
    for (let l = 1; l <= 60; l++) {
      expect(levelAt(xpFor(l)).level).toBe(l)
      if (l > 1) expect(levelAt(xpFor(l) - 1).level).toBe(l - 1)
      expect(levelAt(xpFor(l)).into).toBe(0)
    }
  })
  it('starts at Rookie 1 and climbs the ranks', () => {
    expect(levelAt(0)).toMatchObject({ level: 1, rank: 'Rookie', into: 0 })
    expect(levelAt(xpFor(10)).rank).toBe('Iron')
    expect(levelAt(xpFor(99)).rank).toBe('Immortal')
  })
})

describe('playerGame', () => {
  it('copes with an empty log', () => {
    const g = playerGame([], EX, 4, NOW)
    expect(g.xp).toBe(0)
    expect(g.badges.every((b) => b.tier === 0)).toBe(true)
    expect(g.challenges).toHaveLength(3)
    expect(g.challenges.some((c) => c.done)).toBe(false)
  })
  it('counts the same records as the workout summary', () => {
    const all = demoSessions(starterRoutines(), EX, NOW)
    const records = all.reduce((a, s) => a + sessionPRs(s, all).length, 0)
    expect(playerGame(all, EX, 4, NOW).badges.find((b) => b.id === 'records')!.have).toBe(records)
  })
  it('does not depend on the order sessions are stored in', () => {
    const all = demoSessions(starterRoutines(), EX, NOW)
    expect(playerGame([...all].reverse(), EX, 4, NOW)).toEqual(playerGame(all, EX, 4, NOW))
  })
  it('keeps going when an exercise was deleted', () => {
    expect(playerGame([workout(NOW, 'gone', [set(50, 10)])], EX, 4, NOW).xp).toBeGreaterThan(0)
  })
  it('gives a one-set quick log no workout credit', () => {
    const g = playerGame([workout(NOW, 'squat', [set(50, 10)])], EX, 4, NOW)
    expect(g.badges.find((b) => b.id === 'workouts')!.have).toBe(0)
  })
  it('ignores unticked sets', () => {
    expect(playerGame([workout(NOW, 'squat', [set(50, 10, { done: false })])], EX, 4, NOW).xp).toBe(0)
  })
})

describe('challenges', () => {
  it('stay fixed all week and change the next one', () => {
    const sunday = startOfWeek(NOW)
    const ids = (t: number) => playerGame([], EX, 4, t).challenges.map((c) => c.id)
    expect(ids(sunday)).toEqual(ids(addDays(sunday, 6)))
    expect(ids(sunday)).not.toEqual(ids(addDays(sunday, 7)))
  })
  it('a workout never moves its own week’s target', () => {
    const all = demoSessions(starterRoutines(), EX, NOW)
    const targets = (s: Session[]) => playerGame(s, EX, 4, NOW).challenges.map((c) => c.target)
    expect(
      targets([
        ...all,
        workout(
          NOW,
          'squat',
          Array.from({ length: 30 }, () => set(100, 10)),
        ),
      ]),
    ).toEqual(targets(all))
  })
})

describe('earnedBy', () => {
  it('reports only what this workout added', () => {
    const before = Array.from({ length: 4 }, (_, i) =>
      workout(
        addDays(NOW, -20 + i),
        'squat',
        Array.from({ length: 6 }, () => set(60, 8)),
      ),
    )
    const now = workout(
      NOW,
      'squat',
      Array.from({ length: 6 }, () => set(80, 8)),
    )
    const e = earnedBy(now.id, [...before, now], EX, 4, NOW)
    expect(e.after.xp).toBeGreaterThan(e.before.xp)
    expect(e.badges.map((b) => b.id)).toContain('workouts')
    expect(e.badges.map((b) => b.id)).not.toContain('early')
  })
})

describe('likeLifting', () => {
  it('fits the weight, reads naturally and is stable', () => {
    expect(likeLifting(5, 'a')).toBeUndefined()
    for (const kg of [30, 90, 480, 2600, 8313, 18013, 62000, 900000]) {
      const text = likeLifting(kg, 'abc')!
      expect(text).toBe(likeLifting(kg, 'abc'))
      expect(text).toMatch(/^(an? |\d+ )/)
      expect(text).not.toMatch(/^[01] /)
    }
  })
})

describe('previous numbers', () => {
  const last = workout(addDays(NOW, -3), 'squat', [set(20, 10, { warmup: true }), set(60, 8), set(48, 8, { tag: 'drop' }), set(65, 6)])
  it('line up by working set, past warm-ups and drops', () => {
    const prev = previousSets([last], 'squat', NOW)
    expect(prev.map((p) => p.weight)).toEqual([60, 65])
    const today = [set(20, 10, { warmup: true }), set(0, 0), set(0, 0)]
    expect(previousAt(prev, today, 0)).toBeUndefined()
    expect(previousAt(prev, today, 1)?.weight).toBe(60)
    expect(previousAt(prev, today, 2)?.weight).toBe(65)
    expect(previousAt(undefined, today, 1)).toBeUndefined()
  })
  it('drop sets are never suggested as working weights', () => {
    const s = suggestFor([{ ...last, id: 'a', startedAt: addDays(NOW, -6) }, last], EX.squat, NOW)
    expect(s?.sets.map((x) => x.weight)).toEqual([60, 65])
  })
})
