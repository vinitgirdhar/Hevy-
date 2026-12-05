import { describe, expect, it } from 'vitest'
import type { Session, SetEntry } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { analyzeMuscles, exerciseStress, muscleFatigue, halfLifeScale, HOUR, ratingStress, setTypeStress } from './recovery'

const ex = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
const DAY = 24 * HOUR
const T0 = new Date('2026-11-20T18:00:00').getTime()

const session = (at: number, exerciseId: string, extra: Partial<SetEntry> = {}, rating?: Session['rating']): Session => ({
  id: `s${at}${exerciseId}`,
  name: 'W',
  startedAt: at,
  endedAt: at + HOUR,
  rating,
  exercises: [
    { id: 'e', exerciseId, sets: Array.from({ length: 4 }, (_, i) => ({ id: `${i}`, weight: 60, reps: 8, done: true, completedAt: at + i * 1e5, ...extra })) },
  ],
})
const fresh = (s: Session[], at: number, id: string, profile = {}) => analyzeMuscles(s, ex, at, profile).find((m) => m.id === id)!

describe('recovery factors', () => {
  it('older, novice and male lifters clear fatigue more slowly', () => {
    expect(halfLifeScale({ age: 50 })).toBeGreaterThan(halfLifeScale({ age: 25 }))
    expect(halfLifeScale({ experience: 'beginner' })).toBeGreaterThan(halfLifeScale({ experience: 'advanced' }))
    expect(halfLifeScale({ sex: 'female' })).toBeLessThan(halfLifeScale({ sex: 'male' }))
    expect(halfLifeScale({})).toBe(1)
  })
  it('eccentric-heavy lifts, failure and drop sets, and hard sessions add more fatigue', () => {
    expect(exerciseStress({ name: 'Romanian Deadlift' })).toBeGreaterThan(exerciseStress({ name: 'Leg Press' }))
    expect(setTypeStress({ tag: 'drop' })).toBeGreaterThan(1)
    expect(setTypeStress({})).toBe(1)
    expect(ratingStress(6)).toBeGreaterThan(ratingStress(3))
    expect(ratingStress(1)).toBeLessThan(1)
  })
  it('the same workout leaves a 50-year-old less recovered a day later', () => {
    const s = [session(T0, 'bench-press')]
    expect(fresh(s, T0 + DAY, 'chest', { age: 50 }).pct).toBeLessThan(fresh(s, T0 + DAY, 'chest', { age: 25 }).pct)
  })
  it('a workout rated Gandfaad (6) leaves more fatigue than one rated Easy', () => {
    const at = T0 + 12 * HOUR
    expect(fresh([session(T0, 'bench-press', {}, 6)], at, 'chest').pct).toBeLessThan(fresh([session(T0, 'bench-press', {}, 1)], at, 'chest').pct)
  })
  it('a lift not done for over 4 weeks hits harder than a practised one (repeated-bout effect)', () => {
    const at = T0 + 40 * DAY
    const today = session(at - 6 * HOUR, 'bench-press')
    const history = session(T0, 'squat') // history reaching back more than 4 weeks
    const practised = muscleFatigue([history, session(T0 + 30 * DAY, 'bench-press'), today], ex, at).chest
    const novel = muscleFatigue([history, today], ex, at).chest
    expect(novel).toBeCloseTo(practised * 1.3, 5)
  })
})
