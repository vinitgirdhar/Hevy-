import type { SetEntry } from '../types'

export type EffortLevel = 1 | 2 | 3 | 4 | 5

/**
 * How close to failure a set went, logged instead of reps on "to failure" exercises.
 * Based on reps-in-reserve (RIR): 5 = true failure, 1 = 4+ reps left.
 */
export const EFFORT: Record<EffortLevel, { label: string; sub: string; factor: number }> = {
  1: { label: 'Easy', sub: '4+ reps left', factor: 0.6 },
  2: { label: 'Moderate', sub: '3 reps left', factor: 0.8 },
  3: { label: 'Hard', sub: '2 reps left', factor: 0.9 },
  4: { label: 'Near failure', sub: '1 rep left', factor: 1 },
  // ponytail: failure adds fatigue without adding much stimulus over 1 RIR, so it only nudges above 1
  5: { label: 'Failure', sub: 'Nothing left', factor: 1.1 },
}

export const EFFORT_LEVELS = [1, 2, 3, 4, 5] as const

/** A set counts as logged when it has reps, or an effort level on a to-failure exercise. */
export function hasWork(set: Pick<SetEntry, 'reps' | 'effort'>): boolean {
  return set.reps > 0 || !!set.effort
}
