import type { MuscleId } from '../types'

export type MuscleGroup = 'push' | 'pull' | 'legs' | 'core'

export interface MuscleProfile {
  name: string
  /** Hours for accumulated fatigue to halve. Bigger / more eccentric-loaded muscles recover slower. */
  halfLife: number
  /** Effective hard sets that fully deplete the muscle in one go. */
  capacity: number
  group: MuscleGroup
  side: 'front' | 'back'
}

// ponytail: population-average constants; personalise from logged soreness / performance once backend exists.
export const MUSCLES: Record<MuscleId, MuscleProfile> = {
  chest: { name: 'Chest', halfLife: 24, capacity: 10, group: 'push', side: 'front' },
  deltoids: { name: 'Shoulders', halfLife: 20, capacity: 9, group: 'push', side: 'front' },
  triceps: { name: 'Triceps', halfLife: 18, capacity: 8, group: 'push', side: 'back' },
  'upper-back': { name: 'Lats & Upper Back', halfLife: 24, capacity: 11, group: 'pull', side: 'back' },
  trapezius: { name: 'Traps', halfLife: 20, capacity: 9, group: 'pull', side: 'back' },
  biceps: { name: 'Biceps', halfLife: 18, capacity: 8, group: 'pull', side: 'front' },
  forearm: { name: 'Forearms', halfLife: 14, capacity: 8, group: 'pull', side: 'front' },
  'lower-back': { name: 'Lower Back', halfLife: 30, capacity: 7, group: 'legs', side: 'back' },
  quadriceps: { name: 'Quads', halfLife: 30, capacity: 11, group: 'legs', side: 'front' },
  hamstring: { name: 'Hamstrings', halfLife: 30, capacity: 9, group: 'legs', side: 'back' },
  gluteal: { name: 'Glutes', halfLife: 28, capacity: 10, group: 'legs', side: 'back' },
  adductors: { name: 'Adductors', halfLife: 24, capacity: 8, group: 'legs', side: 'front' },
  calves: { name: 'Calves', halfLife: 16, capacity: 8, group: 'legs', side: 'back' },
  abs: { name: 'Abs', halfLife: 14, capacity: 8, group: 'core', side: 'front' },
  obliques: { name: 'Obliques', halfLife: 14, capacity: 8, group: 'core', side: 'front' },
}

export const MUSCLE_IDS = Object.keys(MUSCLES) as MuscleId[]

export const GROUP_LABEL: Record<MuscleGroup, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
}

/**
 * Helpers that usually work alongside each prime mover (half a set each in the recovery model).
 * Lets a custom exercise ask only "what does it train?"; the rest is filled in.
 */
const HELPERS: Record<MuscleId, MuscleId[]> = {
  chest: ['triceps', 'deltoids'],
  deltoids: ['triceps', 'trapezius'],
  triceps: [],
  'upper-back': ['biceps', 'forearm'],
  trapezius: ['forearm'],
  biceps: ['forearm'],
  forearm: [],
  'lower-back': ['gluteal', 'hamstring'],
  quadriceps: ['gluteal', 'adductors'],
  hamstring: ['gluteal'],
  gluteal: ['hamstring'],
  adductors: [],
  calves: [],
  abs: ['obliques'],
  obliques: ['abs'],
}

export function inferSecondary(primary: MuscleId[]): MuscleId[] {
  return [...new Set(primary.flatMap((m) => HELPERS[m]))].filter((m) => !primary.includes(m))
}
