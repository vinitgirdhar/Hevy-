import type { Session, SessionExercise, SetEntry } from '../types'
import { uid } from './format'

export type SetPatch = Partial<Pick<SetEntry, 'weight' | 'reps' | 'note' | 'warmup' | 'tag' | 'completedAt' | 'effort'>>

/** Keep the session's time window covering its sets after an edit. */
function refit(sess: Session, exercises: SessionExercise[]): Session {
  const times = exercises.flatMap((e) => e.sets.map((x) => x.completedAt ?? sess.startedAt))
  if (!times.length) return { ...sess, exercises }
  return {
    ...sess,
    exercises,
    startedAt: Math.min(sess.startedAt, ...times),
    endedAt: sess.endedAt === undefined ? undefined : Math.max(sess.endedAt, ...times),
  }
}

/** Edit one set; optionally move it to a different exercise within the same session. */
export function editSessionSet(sess: Session, setId: string, patch: SetPatch, exerciseId: string | undefined, dropEmpty: boolean): Session {
  let moved: SetEntry | undefined
  let exs = sess.exercises.map((e) => {
    const st = e.sets.find((x) => x.id === setId)
    if (!st) return e
    const next = { ...st, ...patch }
    if (exerciseId && exerciseId !== e.exerciseId) {
      moved = next
      return { ...e, sets: e.sets.filter((x) => x.id !== setId) }
    }
    return { ...e, sets: e.sets.map((x) => (x.id === setId ? next : x)) }
  })
  if (moved && exerciseId) {
    const m = moved
    exs = exs.some((e) => e.exerciseId === exerciseId)
      ? exs.map((e) => (e.exerciseId === exerciseId ? { ...e, sets: [...e.sets, m] } : e))
      : [...exs, { id: uid(), exerciseId, sets: [m] }]
  }
  return refit(sess, dropEmpty ? exs.filter((e) => e.sets.length) : exs)
}

export function removeSessionSet(sess: Session, setId: string, dropEmpty: boolean): Session {
  const exs = sess.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.id !== setId) }))
  return { ...sess, exercises: dropEmpty ? exs.filter((e) => e.sets.length) : exs }
}

/**
 * Move a workout to another start time and/or length. Its sets keep their spacing and move with it;
 * a shorter length pulls late sets back inside.
 */
export function retime(s: Session, startedAt: number, minutes?: number): Session {
  const shift = startedAt - s.startedAt
  if (!shift && minutes === undefined) return s
  const endedAt = minutes === undefined ? s.endedAt && s.endedAt + shift : startedAt + minutes * 60_000
  const at = (t: number) => Math.min(Math.max(t + shift, startedAt), endedAt ?? Infinity)
  return {
    ...s,
    startedAt,
    endedAt,
    exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => (x.completedAt ? { ...x, completedAt: at(x.completedAt) } : x)) })),
  }
}
