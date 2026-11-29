import { describe, expect, it } from 'vitest'
import { extractPlan, resolveExercises, toRoutines } from './planImport'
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
