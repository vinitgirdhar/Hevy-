import { describe, expect, it, vi } from 'vitest'
import { awaitPlan, extractPlan, resolveExercises, shouldOfferPlan, snoozePlan, toRoutines } from './planImport'
import { DEFAULT_EXERCISES } from '../data/exercises'

const reply = `Here's your new split. Push focuses on…

\`\`\`hevy-plan
{
  "name": "PPL Hypertrophy",
  "days": [
    { "name": "Push", "exercises": [
      { "name": "Bench Press", "sets": 4, "reps": "6-8" },
      { "name": "cable lateral raises", "sets": 3, "reps": 15 },
      { "name": "Zercher Carry Thing", "sets": 2, "reps": 12 },
    ]},
    { "name": "Day 2", "exercises": [{ "name": "Lat Pulldown", "sets": 20, "reps": 10 }] }
  ]
}
\`\`\``

describe('plan import', () => {
  it('reads the fenced block, tolerating trailing commas and rep ranges', () => {
    const p = extractPlan(reply)
    expect(p.name).toBe('PPL Hypertrophy')
    expect(p.days[0].exercises[0]).toEqual({ name: 'Bench Press', sets: 4, reps: 8 })
    expect(p.days[1].exercises[0].sets).toBe(10) // clamped
  })

  it('matches library names, plurals, and creates unknown ones', () => {
    const p = extractPlan(reply)
    const r = resolveExercises(p, DEFAULT_EXERCISES)
    expect(r[0][0].exercise.id).toBe('bench-press')
    expect(r[0][1].exercise.name).toBe('Cable Lateral Raise')
    expect(r[0][1].isNew).toBe(false)
    expect(r[0][2].isNew).toBe(true)
    const routines = toRoutines(p, r)
    expect(routines.map((x) => x.name)).toEqual(['Push', 'PPL Hypertrophy · Day 2'])
    expect(routines[0].exercises[0]).toEqual({ exerciseId: 'bench-press', sets: 4, reps: 8 })
  })

  it('explains a paste with no plan', () => {
    expect(() => extractPlan('just some advice')).toThrow(/No plan found/)
  })
})

describe('plan pop-up', () => {
  it('opens by itself once per request, then stays away until the AI is asked again', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
    awaitPlan()
    expect(shouldOfferPlan()).toBe(false) // still heading to the AI
    vi.setSystemTime(1_010_000)
    expect(shouldOfferPlan()).toBe(true)
    snoozePlan() // shown once
    vi.setSystemTime(1_010_000 + 3 * 3600e3)
    expect(shouldOfferPlan()).toBe(false) // hours later, still quiet
    awaitPlan() // asked the AI again
    vi.setSystemTime(1_010_000 + 3 * 3600e3 + 5000)
    expect(shouldOfferPlan()).toBe(true)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})
