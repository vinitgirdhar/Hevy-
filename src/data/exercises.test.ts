import { describe, expect, it } from 'vitest'
import { DEFAULT_EXERCISES } from './exercises'
import { MUSCLE_IDS } from '../brain/muscles'

describe('exercise library', () => {
  it('has unique ids and names, valid muscles, and keeps the core ids', () => {
    const ids = DEFAULT_EXERCISES.map((e) => e.id)
    const names = DEFAULT_EXERCISES.map((e) => e.name.toLowerCase())
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(names).size).toBe(names.length)
    expect(ids).toContain('bench-press')
    expect(ids).toContain('tricep-pushdown')
    for (const e of DEFAULT_EXERCISES) {
      expect(e.primary.length).toBeGreaterThan(0)
      for (const m of [...e.primary, ...e.secondary]) expect(MUSCLE_IDS).toContain(m)
    }
    expect(DEFAULT_EXERCISES.length).toBeGreaterThan(400)
  })
})
