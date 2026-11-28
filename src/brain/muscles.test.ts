import { describe, expect, it } from 'vitest'
import { inferSecondary } from './muscles'

describe('inferSecondary', () => {
  it('fills in helpers and never repeats a primary', () => {
    expect(inferSecondary(['chest'])).toEqual(['triceps', 'deltoids'])
    expect(inferSecondary(['chest', 'triceps'])).toEqual(['deltoids'])
    expect(inferSecondary(['hamstring', 'gluteal'])).toEqual([])
    expect(inferSecondary([])).toEqual([])
  })
})
