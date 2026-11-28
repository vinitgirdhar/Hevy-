import { describe, expect, it } from 'vitest'
import { guessExercise } from './guessExercise'
import { DEFAULT_EXERCISES } from '../data/exercises'

const g = (name: string) => guessExercise(name, DEFAULT_EXERCISES)

describe('guessExercise', () => {
  it('matches a close library exercise', () => {
    const r = g('seated cable rows')
    expect(r.like).toBe('Seated Cable Row')
    expect(r.primary).toEqual(['upper-back'])
    expect(r.equipment).toBe('cable')
  })

  it('falls back to keywords for names not in the library', () => {
    expect(g('back rowing').primary).toEqual(['upper-back'])
    expect(g('back rowing').secondary).toContain('biceps')
    expect(g('dumbbell leg curl thing').primary).toContain('hamstring') // 'leg curl' is not read as a biceps curl
    expect(g('crazy curl variation').primary).toEqual(['biceps'])
  })

  it('reads equipment from the name', () => {
    expect(g('smith shoulder thing').equipment).toBe('machine')
    expect(g('db bicep blaster').equipment).toBe('dumbbell')
    expect(g('mystery move').equipment).toBe('other')
  })

  it('returns no muscles when nothing is recognisable', () => {
    expect(g('zzz').primary).toEqual([])
  })
})
