import type { RoutineExercise, Session, SessionExercise, SetEntry } from '../types'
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

/** Is this exercise done straight after another one (some of its sets hang under that exercise's sets)? */
export const isPartner = (ex: SessionExercise): boolean => ex.sets.some((x) => x.pairedWith)

/** Does another exercise's sets hang under this one's? */
export const hasPartner = (s: Session, ex: SessionExercise): boolean => ex.sets.some((x) => pairedSets(s, x.id).length)

const unpair = (x: SetEntry): SetEntry => ({ ...x, pairedWith: undefined })

/**
 * Pair two whole exercises: every set still to do gets a partner set straight after it. A partner already in
 * the workout brings its own planned sets (extras stay on its own card); a new one gets `plan(n)`.
 */
export function linkSuperset(
  s: Session,
  exId: string,
  partnerExerciseId: string,
  plan: (count: number) => Array<{ weight: number; reps: number }> = () => [],
): Session {
  const owner = s.exercises.find((e) => e.id === exId)
  if (!owner || owner.exerciseId === partnerExerciseId || isPartner(owner)) return s
  const partner = s.exercises.find((e) => e.exerciseId === partnerExerciseId)
  if (partner && (hasPartner(s, partner) || isPartner(partner))) return s
  const open = owner.sets.filter((x) => !x.done && !x.warmup && x.tag !== 'drop' && !pairedSets(s, x.id).length)
  if (!open.length) return s

  const planned = partner?.sets.filter((x) => !x.done && !x.warmup && x.tag !== 'drop') ?? []
  const fresh = planned.length ? [] : plan(open.length)
  const made: SetEntry[] = fresh.map((p, i) => ({ id: uid(), weight: p.weight, reps: p.reps, done: false, pairedWith: open[i].id }))
  const pairs = new Map(planned.slice(0, open.length).map((x, i) => [x.id, open[i].id]))
  const base: SessionExercise = partner ?? { id: uid(), exerciseId: partnerExerciseId, sets: [] }
  const linked: SessionExercise = {
    ...base,
    supersetOf: exId,
    sets: [...base.sets.map((x) => (pairs.has(x.id) ? { ...x, pairedWith: pairs.get(x.id) } : x)), ...made],
  }
  // the partner moves right under the exercise it follows
  return {
    ...s,
    exercises: s.exercises.filter((e) => e.id !== linked.id).flatMap((e) => (e.id === exId ? [{ ...e, supersetWith: partnerExerciseId }, linked] : [e])),
  }
}

/** Undo a superset: the partner's sets go back to its own card. */
export function unlinkSuperset(s: Session, exId: string): Session {
  const ids = new Set(s.exercises.find((e) => e.id === exId)?.sets.map((x) => x.id))
  return {
    ...s,
    exercises: s.exercises.map((e) => {
      if (e.id === exId) return { ...e, supersetWith: undefined }
      if (!e.sets.some((x) => x.pairedWith && ids.has(x.pairedWith))) return e
      return { ...e, supersetOf: undefined, sets: e.sets.map((x) => (x.pairedWith && ids.has(x.pairedWith) ? unpair(x) : x)) }
    }),
  }
}

/** One more set like the last one; in a superset the partner gets its set too, so the round stays whole. */
export function addSet(s: Session, exId: string): Session {
  const ex = s.exercises.find((e) => e.id === exId)
  if (!ex) return s
  const last = ownSets(ex).at(-1)?.set
  const set: SetEntry = { id: uid(), weight: last?.weight ?? 0, reps: last?.reps ?? 10, done: false }
  const next = { ...s, exercises: s.exercises.map((e) => (e.id === exId ? { ...e, sets: [...e.sets, set] } : e)) }
  const partner = last && pairedSets(s, last.id)[0]?.ex.exerciseId
  return partner ? addSupersetSet(next, exId, set.id, partner) : next
}

/** Delete a set. Its superset partner goes with it if still to do; a finished one stays as a set of its own. */
export function removeSet(s: Session, exId: string, setId: string): Session {
  const exercises = s.exercises
    .map((e) => ({
      ...e,
      sets: e.sets.filter((x) => !(e.id === exId && x.id === setId) && (x.pairedWith !== setId || x.done)).map((x) => (x.pairedWith === setId ? unpair(x) : x)),
    }))
    .filter((e) => e.sets.length || !e.supersetOf)
  return { ...s, exercises }
}

/** Take an exercise out of the workout; a superset partner stays, on its own card. */
export function removeExercise(s: Session, exId: string): Session {
  const free = unlinkSuperset(s, exId)
  const ex = free.exercises.find((e) => e.id === exId)
  const exercises = free.exercises.filter((e) => e.id !== exId).map((e) => (e.id === ex?.supersetOf ? { ...e, supersetWith: undefined } : e))
  return { ...free, exercises }
}

/** The next set to do, in the order you'd do them (a superset partner comes straight after its set). */
export function nextSet(s: Session): { ex: SessionExercise; i: number } | undefined {
  for (const ex of s.exercises)
    for (const { set, i } of ownSets(ex)) {
      if (!set.done) return { ex, i }
      const p = pairedSets(s, set.id).find((x) => !x.set.done)
      if (p) return { ex: p.ex, i: p.i }
    }
  return undefined
}

/** Where a planned superset partner sits in a routine's list (-1 when there is none, or it was removed). */
export const partnerIndex = (list: RoutineExercise[], i: number): number =>
  list[i].supersetWith ? list.findIndex((e, j) => j !== i && e.exerciseId === list[i].supersetWith) : -1

/** Can a routine's exercise be paired with the one below it (both free of other supersets, and different)? */
export function linkable(list: RoutineExercise[], i: number): boolean {
  const next = list[i + 1]
  if (!next || next.exerciseId === list[i].exerciseId) return false
  const busy = (j: number) => partnerIndex(list, j) >= 0 || list.some((_, k) => partnerIndex(list, k) === j)
  return !busy(i) && !busy(i + 1)
}
