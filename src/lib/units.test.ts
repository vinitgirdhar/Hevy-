import { afterEach, describe, expect, it } from 'vitest'
import { cmToFtIn, fmtWeight, fromShown, ftInToCm, setWeightUnit, toShown } from './units'
import { weightStep } from '../brain/progression'

afterEach(() => setWeightUnit('kg'))

describe('units', () => {
  it('round-trips pounds through kg storage', () => {
    setWeightUnit('lb')
    expect(toShown(fromShown(45))).toBe(45)
    expect(toShown(fromShown(22.5))).toBe(22.5)
    expect(fmtWeight(100)).toBe('220.5 lb')
  })

  it('leaves kg alone', () => {
    expect(fmtWeight(22.5)).toBe('22.5 kg')
    expect(fromShown(40)).toBe(40)
  })

  it('converts height', () => {
    expect(cmToFtIn(180)).toEqual({ ft: 5, inch: 11 })
    expect(ftInToCm(5, 11)).toBe(180)
  })

  it('progresses in pound plates when the unit is lb', () => {
    setWeightUnit('lb')
    expect(toShown(weightStep(100, 'barbell'))).toBe(10) // 220 lb bar → +10 lb
    expect(toShown(weightStep(20, 'dumbbell'))).toBe(5)
  })
})
