import { describe, expect, it } from 'vitest'
import { searchExercises } from './search'
import { DEFAULT_EXERCISES } from '../data/exercises'

const top = (q: string, n = 3) =>
  searchExercises(q, DEFAULT_EXERCISES)
    .slice(0, n)
    .map((e) => e.name)
const has = (q: string, name: string, within = 5) => expect(top(q, within)).toContain(name)

describe('exercise search', () => {
  it('finds chest presses for "chest press", names first, then chest press moves by muscle', () => {
    const r = top('chest press', 8)
    expect(r[0]).toMatch(/Chest Press/)
    expect(searchExercises('chest press', DEFAULT_EXERCISES).map((e) => e.name)).toContain('Bench Press')
  })
  it('ignores word order', () => has('press chest', 'Machine Chest Press'))
  it('understands gym shorthand', () => {
    has('db row', 'Dumbbell Row')
    has('ohp', 'Overhead Press')
    has('rdl', 'Romanian Deadlift')
  })
  it('handles plurals, hyphens and glued words', () => {
    has('pull-ups', 'Pull Up')
    has('pullups', 'Pull Up')
    expect(top('pullups', 3)).not.toContain('Push Up')
    has('lateral raises', 'Lateral Raise')
  })
  it('forgives typos', () => {
    has('tricep pushdwon', 'Tricep Pushdown')
    has('laterl raise', 'Lateral Raise')
  })
  it('puts the exact name first', () => expect(top('Bench Press', 1)).toEqual(['Bench Press']))
  it('matches a muscle on its own', () => {
    const r = searchExercises('hamstrings', DEFAULT_EXERCISES)
    expect(r.length).toBeGreaterThan(3)
    expect(r.every((e) => e.primary.includes('hamstring') || /hamstring/i.test(e.name))).toBe(true)
  })
  it('does not let short words prefix-match ("abs" is not abduction)', () => {
    expect(top('abs', 6).some((n) => /abduction/i.test(n))).toBe(false)
  })
  it('returns nothing for nonsense', () => expect(searchExercises('zzqx', DEFAULT_EXERCISES)).toEqual([]))
})
