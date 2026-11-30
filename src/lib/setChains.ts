import type { Session, SessionExercise, SetEntry } from '../types'
import { uid } from './format'

/**
 * Drop sets and supersets, added after any set mid-workout.
 *
 * - A drop set is a set of the same exercise tagged 'drop', placed right after the set it follows
 *   (after any drops already there), at ~80% of that weight.
 * - A superset set belongs to the partner exercise (so its history, PRs and volume stay correct) and
 *   carries `pairedWith` = the set it was done straight after. The logger shows it nested under that set.
 *   A partner that only exists for the superset is marked `supersetOf` and has no card of its own.
 */

/** ~80% of the weight, rounded to the plate step (kg values in, kg out). */
export function dropWeight(kg: number, stepKg: number): number {
  if (!kg) return 0
  return Math.max(stepKg, Math.round((kg * 0.8) / stepKg) * stepKg)
}

export function addDropSet(s: Session, exId: string, afterSetId: string, stepKg: number): Session {
  return {
    ...s,
    exercises: s.exercises.map((e) => {
      if (e.id !== exId) return e
      const i = e.sets.findIndex((x) => x.id === afterSetId)
      if (i < 0) return e
      let j = i + 1
      while (e.sets[j]?.tag === 'drop') j++
      const from = e.sets[j - 1]
      const drop: SetEntry = { id: uid(), weight: dropWeight(from.weight, stepKg), reps: from.reps, done: false, tag: 'drop' }
      return { ...e, sets: [...e.sets.slice(0, j), drop, ...e.sets.slice(j)] }
    }),
  }
}

/** Partner set right after `afterSetId`; creates the partner exercise (hidden card) when it isn't in the workout yet. */
export function addSupersetSet(s: Session, exId: string, afterSetId: string, partnerExerciseId: string, guess?: { weight: number; reps: number }): Session {
  const owner = s.exercises.find((e) => e.id === exId)
  if (!owner || partnerExerciseId === owner.exerciseId) return s
  const partner = s.exercises.find((e) => e.exerciseId === partnerExerciseId)
  const last = partner?.sets.filter((x) => x.pairedWith).at(-1)
  const set: SetEntry = { id: uid(), weight: last?.weight ?? guess?.weight ?? 0, reps: last?.reps ?? guess?.reps ?? 10, done: false, pairedWith: afterSetId }
  const withPartner = { ...owner, supersetWith: partnerExerciseId }
  if (partner) {
    return {
      ...s,
      exercises: s.exercises.map((e) => (e.id === exId ? withPartner : e.id === partner.id ? { ...e, sets: [...e.sets, set] } : e)),
    }
  }
  const fresh: SessionExercise = { id: uid(), exerciseId: partnerExerciseId, sets: [set], supersetOf: exId }
  const at = s.exercises.findIndex((e) => e.id === exId) + 1
  const exercises = s.exercises.map((e) => (e.id === exId ? withPartner : e))
  return { ...s, exercises: [...exercises.slice(0, at), fresh, ...exercises.slice(at)] }
}

/** Partner sets done straight after this set, wherever they live in the workout. */
export function pairedSets(s: Session, setId: string): Array<{ ex: SessionExercise; set: SetEntry; i: number }> {
  const out: Array<{ ex: SessionExercise; set: SetEntry; i: number }> = []
  for (const ex of s.exercises) ex.sets.forEach((set, i) => set.pairedWith === setId && out.push({ ex, set, i }))
  return out
}

/** Does something come straight after this set (a drop or a superset partner still to do), so rest should wait? */
export function hasFollowUp(s: Session, ex: SessionExercise, i: number): boolean {
  if (ex.sets[i + 1]?.tag === 'drop' && !ex.sets[i + 1].done) return true
  return pairedSets(s, ex.sets[i].id).some((p) => !p.set.done)
}

/** A card shows its own sets; superset partners are drawn under the set they follow instead. */
export const ownSets = (ex: SessionExercise): Array<{ set: SetEntry; i: number }> => ex.sets.map((set, i) => ({ set, i })).filter(({ set }) => !set.pairedWith)

/**
 * Change one set. Typing into a later set also ticks the filled, unticked sets above it (moving on means
 * those were done). A set that's already ticked, or a superset partner row, changes on its own.
 */
export function editSetCatchUp(sets: SetEntry[], setId: string, patch: Partial<SetEntry>, filled: (x: SetEntry) => boolean, now: number): SetEntry[] {
  const i = sets.findIndex((x) => x.id === setId)
  const catchUp = i >= 0 && !sets[i].done && !sets[i].pairedWith
  return sets.map((x, j) => {
    if (j === i) return { ...x, ...patch }
    if (catchUp && j < i && !x.done && !x.pairedWith && filled(x)) return { ...x, done: true, completedAt: now }
    return x
  })
}
