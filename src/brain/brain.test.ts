import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { analyzeMuscles, calibration, HOUR, suggestNext } from './recovery'
const DAY_MS = 24 * HOUR
import { weeklyStreak, addDays, startOfWeek, summarize } from './stats'
import { buildPlan, planToRoutines, programsFor } from './plan'

const ex = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
const T0 = new Date('2026-11-20T18:00:00').getTime()

function bench(at: number, sets = 10, warmup = false): Session {
  return {
    id: 'b' + at,
    name: 'Chest',
    startedAt: at,
    endedAt: at + HOUR,
    exercises: [
      {
        id: 'x',
        exerciseId: 'bench-press',
        sets: Array.from({ length: sets }, (_, i) => ({ id: String(i), weight: 100, reps: 5, done: true, completedAt: at + i * 120e3, warmup })),
      },
    ],
  }
}

const pct = (sessions: Session[], at: number, id: string) => analyzeMuscles(sessions, ex, at).find((m) => m.id === id)!

describe('recovery brain', () => {
  it('untrained muscles are fresh at 100%', () => {
    const m = pct([], T0, 'chest')
    expect(m.pct).toBe(100)
    expect(m.state).toBe('fresh')
  })

  it('hard chest day depletes chest, recovers over ~3 days', () => {
    const s = [bench(T0)]
    const right = pct(s, T0 + 0.5 * HOUR, 'chest')
    expect(right.state).toBe('depleted')
    expect(right.readyInH).toBeGreaterThan(24)
    expect(pct(s, T0 + 30 * HOUR, 'chest').state).toBe('fatigued')
    expect(pct(s, T0 + 72 * HOUR, 'chest').state).toBe('recovered')
  })

  it('secondary muscles fatigue less than primary', () => {
    const s = [bench(T0)]
    const at = T0 + 2 * HOUR
    expect(pct(s, at, 'triceps').pct).toBeGreaterThan(pct(s, at, 'chest').pct)
  })

  it('warm-up sets do not cause fatigue', () => {
    expect(pct([bench(T0, 10, true)], T0 + HOUR, 'chest').pct).toBe(100)
  })

  it('future sessions are ignored (time travel on body tab)', () => {
    expect(pct([bench(T0)], T0 - HOUR, 'chest').pct).toBe(100)
  })

  it('suggests the routine with the freshest muscles', () => {
    const routines = [
      { id: 'push', name: 'Push', color: 'red' as const, exercises: [{ exerciseId: 'bench-press', sets: 3, reps: 8 }] },
      { id: 'legs', name: 'Legs', color: 'red' as const, exercises: [{ exerciseId: 'squat', sets: 3, reps: 8 }] },
    ]
    const st = analyzeMuscles([bench(T0)], ex, T0 + 2 * HOUR)
    expect(suggestNext(st, routines, ex)?.routineId).toBe('legs')
  })

  it('makes no suggestion until calibrated', () => {
    const st = analyzeMuscles([], ex, T0)
    expect(suggestNext(st, [], ex, false)).toBeNull()
    expect(calibration([]).calibrated).toBe(false)
    expect(calibration([bench(T0), bench(T0 + DAY_MS), bench(T0 + 2 * DAY_MS)]).calibrated).toBe(true)
  })

  it('learns personal capacity: a usual 6-set chest day drains as much as a usual 12-set one', () => {
    const light = [0, 2, 4].map((d) => bench(T0 + d * DAY_MS, 6))
    const heavy = [0, 2, 4].map((d) => bench(T0 + d * DAY_MS, 12))
    const at = T0 + 4 * DAY_MS + HOUR
    const a = analyzeMuscles(light, ex, at).find((m) => m.id === 'chest')!.pct
    const b = analyzeMuscles(heavy, ex, at).find((m) => m.id === 'chest')!.pct
    expect(Math.abs(a - b)).toBeLessThan(20)
  })
})

describe('stats', () => {
  it('weekly streak counts consecutive goal weeks, current week in progress does not break it', () => {
    const now = addDays(startOfWeek(T0), 1) + 10 * HOUR // Monday
    const sessions = [-1, -2, -3].flatMap((w) => [0, 2, 4].map((d) => bench(addDays(startOfWeek(now), w * 7 + d) + 18 * HOUR)))
    const s = weeklyStreak(sessions, 3, now)
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
    expect(s.thisWeek).toBe(0)
  })

  it('summarize totals sets, reps, volume and rest', () => {
    const sum = summarize([bench(T0, 3)])
    expect(sum).toMatchObject({ sets: 3, reps: 15, volume: 1500, exercises: 1 })
    expect(sum.avgRestMs).toBe(120e3)
  })

  it('plan builder: every day count has a program, uses known exercises, respects gear and time', () => {
    for (const days of [2, 3, 4, 5, 6]) {
      expect(programsFor(days).length).toBeGreaterThan(0)
      const plan = buildPlan({ days, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 60 }, ex)
      expect(plan.days).toHaveLength(days)
      const routines = planToRoutines(plan)
      for (const r of routines) {
        expect(r.exercises.length).toBeGreaterThan(2)
        for (const e of r.exercises) expect(ex[e.exerciseId]).toBeDefined()
        expect(new Set(r.exercises.map((e) => e.exerciseId)).size).toBe(r.exercises.length) // no repeats in a day
      }
    }
    const db = buildPlan({ days: 3, goal: 'muscle', experience: 'beginner', gear: 'dumbbells', minutes: 45 }, ex)
    for (const d of db.days) for (const it of d.items) expect(['dumbbell', 'bodyweight', 'kettlebell']).toContain(ex[it.exerciseId].equipment)
    const short = buildPlan({ days: 4, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 30 }, ex)
    const long = buildPlan({ days: 4, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 90 }, ex)
    expect(short.days[0].items.length).toBeLessThan(long.days[0].items.length)
  })

  it('plan builder: swaps change the exercise, focus adds volume', () => {
    const base = buildPlan({ days: 4, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 90 }, ex)
    const key = base.days[0].items[0].key
    const swapped = buildPlan({ days: 4, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 90, swaps: { [key]: 1 } }, ex)
    expect(swapped.days[0].items[0].exerciseId).not.toBe(base.days[0].items[0].exerciseId)
    const focused = buildPlan({ days: 4, goal: 'muscle', experience: 'intermediate', gear: 'gym', minutes: 90, focus: 'shoulders' }, ex)
    expect(focused.weeklySets.deltoids).toBeGreaterThan(base.weeklySets.deltoids)
  })
})

describe('share sticker', () => {
  it('splits sets into body areas, secondary muscles count half', async () => {
    const { muscleSplit } = await import('../lib/shareCard')
    const split = muscleSplit(bench(T0, 4), ex)
    expect(split.Chest).toBe(4)
    expect(split.Arms).toBe(2) // triceps secondary
    expect(split.Shoulders).toBe(2) // deltoids secondary
    expect(split.Legs).toBe(0)
  })
})
