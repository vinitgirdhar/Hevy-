/**
 * Display units. Everything is stored in kg and cm; these convert only at the edges (what you see and
 * type). The weight unit is pushed in from the store (main.tsx) so formatters can stay plain functions.
 */
export type WeightUnit = 'kg' | 'lb'
export type HeightUnit = 'cm' | 'ft'

export const LB_PER_KG = 2.2046226218
const CM_PER_IN = 2.54

let unit: WeightUnit = 'kg'
export function setWeightUnit(u: WeightUnit | undefined): void {
  unit = u ?? 'kg'
}
export function weightUnit(): WeightUnit {
  return unit
}

/** kg → the number shown, rounded to 0.1 so 45 lb stored as 20.41 kg reads back as 45 */
export function toShown(kg: number): number {
  const v = unit === 'lb' ? kg * LB_PER_KG : kg
  return Math.round(v * 10) / 10
}
/** number typed in the current unit → kg */
export function fromShown(v: number): number {
  return unit === 'lb' ? v / LB_PER_KG : v
}

/** "40 kg" / "88 lb" */
export function fmtWeight(kg: number): string {
  return `${toShown(kg).toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}`
}

/** stepper sizes in the current unit: small, big */
export function weightSteps(): [number, number] {
  return unit === 'lb' ? [2.5, 5] : [1, 5]
}

export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const total = Math.round(cm / CM_PER_IN)
  return { ft: Math.floor(total / 12), inch: total % 12 }
}
export function ftInToCm(ft: number, inch: number): number {
  return Math.round((ft * 12 + inch) * CM_PER_IN)
}

/** totals (volume, load): whole numbers, "62,331 lb" */
export function fmtVolume(kg: number): string {
  return `${Math.round(unit === 'lb' ? kg * LB_PER_KG : kg).toLocaleString('en-US')} ${unit}`
}
