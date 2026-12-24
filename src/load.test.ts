import { describe, expect, it, vi } from 'vitest'
import type { Session } from './types'
import { DEFAULT_EXERCISES } from './data/exercises'
import { analyzeMuscles } from './brain/recovery'
import { workoutRecap } from './brain/recap'
import { previousSets, sessionPRs, summarize, weeklyStreak } from './brain/stats'
import { suggestFor } from './brain/progression'
import { playerGame } from './brain/game'
import { buildAIPrompt, sessionsCSV } from './lib/exporters'

/**
 * Heavy-history load test: 3 years of training, 5 days a week (~780 workouts, ~19k sets), the size of a
 * long imported Hevy export. Every hot path must stay fast and never throw, including on a log with
 * damaged records.
 */
const ex = Object.fromEntries(DEFAULT_EXERCISES.map((e) => [e.id, e]))
const ids = DEFAULT_EXERCISES.slice(0, 80).map((e) => e.id)
const NOW = new Date('2026-12-07T18:00:00').getTime()
const DAY = 864e5

function history(days = 1095): Session[] {
  const out: Session[] = []
  for (let d = days; d > 0; d--) {
    if (d % 7 === 0 || d % 7 === 3) continue
    const t = NOW - d * DAY
    out.push({
      id: `s${d}`,
      name: ['Push', 'Pull', 'Legs', 'Upper', 'Lower'][d % 5],
      startedAt: t,
      endedAt: t + 3600e3,
      rating: ((d % 6) + 1) as Session['rating'],
      exercises: Array.from({ length: 6 }, (_, i) => ({
        id: `e${d}${i}`,
        exerciseId: ids[(d * 7 + i * 11) % ids.length],
        sets: Array.from({ length: 4 }, (_, k) => ({
          id: `x${d}_${i}_${k}`,
          weight: 40 + (days - d) * 0.05 + k * 2.5,
          reps: 8 + (k % 3),
          done: true,
          completedAt: t + (i * 4 + k) * 120e3,
          ...(k === 0 ? { warmup: true } : {}),
          ...(k === 3 && d % 4 === 0 ? { tag: 'failure' as const } : {}),
          ...(k === 3 && d % 9 === 0 ? { tag: 'drop' as const } : {}),
        })),
      })),
    })
  }
  return out
}

const time = (fn: () => unknown) => {
  const t = performance.now()
  fn()
  return performance.now() - t
}

describe('heavy history', () => {
  const all = history()
  const last = all[all.length - 1]

  it('is the size of a long imported log', () => {
    expect(all.length).toBeGreaterThan(750)
    expect(all.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets.length, 0), 0)).toBeGreaterThan(18000)
  })

  it('recovery, recap, stats and suggestions stay fast', () => {
    expect(time(() => analyzeMuscles(all, ex, NOW, { age: 40, sex: 'male', experience: 'beginner', weightKg: 80 }))).toBeLessThan(150)
    expect(time(() => workoutRecap(last, all, ex, { age: 40 }))).toBeLessThan(150)
    expect(time(() => sessionPRs(last, all))).toBeLessThan(50)
    expect(time(() => summarize(all))).toBeLessThan(50)
    expect(time(() => weeklyStreak(all, 3, NOW))).toBeLessThan(50)
    expect(time(() => playerGame(all, ex, 4, NOW))).toBeLessThan(150)
    // starting a 12-exercise workout: previous sets + a suggestion for each
    expect(time(() => ids.slice(0, 12).forEach((id) => (previousSets(all, id, NOW), suggestFor(all, ex[id], NOW))))).toBeLessThan(150)
  })

  it('exports and the AI prompt handle the whole log', () => {
    let csv = ''
    expect(time(() => (csv = sessionsCSV(all, ex)))).toBeLessThan(500)
    expect(csv.split('\n').length).toBeGreaterThan(18000)
    const d = {
      profile: { name: 'x', weeklyGoal: 4, theme: 'dark', accent: 'lime', restSeconds: 90, bodyModel: 'male' },
      exercises: DEFAULT_EXERCISES,
      routines: [],
      sessions: all,
    }
    expect(buildAIPrompt(d as never, 90).length).toBeGreaterThan(1000)
  })

  it('a log with damaged records still loads, and nothing is written over it if it cannot', async () => {
    const m = new Map<string, string>()
    const good = history(30)
    const damaged = [
      ...good,
      null,
      { id: 5 },
      { id: 'bad', startedAt: NOW, exercises: 'nope' },
      { ...good[0], id: 'half', exercises: [{ exerciseId: 'bench-press', sets: [null, { id: 'ok', weight: 50, reps: 5, done: true }] }] },
    ]
    m.set('viva-heavy', JSON.stringify({ state: { profile: { name: 'Me', weeklyGoal: 4 }, sessions: damaged }, version: 1 }))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => m.set(k, v),
      removeItem: (k: string) => m.delete(k),
    })
    const { useStore } = await import('./store')
    const s = useStore.getState()
    expect(s.sessions.length).toBe(good.length + 1) // the damaged ones dropped, the half-broken one kept
    expect(s.sessions.find((x) => x.id === 'half')!.exercises[0].sets).toHaveLength(1)
    expect(s.profile.name).toBe('Me')
    vi.unstubAllGlobals()
  })
})
