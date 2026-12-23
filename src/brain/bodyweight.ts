import type { Exercise, Session, SetEntry } from '../types'

/**
 * Bodyweight exercises: the weight box holds only what you ADD (belt, vest, dumbbell between the feet),
 * and each completed set also records the part of your body weight it moved (`set.bw`). Load is the sum,
 * so a bodyweight pull-up has real volume, an e1RM and PRs, and a weighted one simply adds on top.
 *
 * The share is the fraction of body mass actually lifted, from biomechanics studies:
 * - pull-ups / chin-ups / muscle-ups ~100% (only the arms below the bar stay put, offset by swing)
 * - dips ~95% (forearms stay on the bars)
 * - push-ups ~64% at the top (~70% decline, ~50% incline or on knees)
 * - squats / lunges / split squats ~85% (the lower legs barely move)
 * - inverted / Australian rows ~60%
 * - calf raises ~100% (the whole body goes up)
 * Holds, crawls, jumps and conditioning moves don't have a meaningful weight × reps, so they stay at 0.
 * Freezing `bw` on the set keeps old workouts right when your body weight changes later.
 */

// keyword table on the exercise name; `bwShare` on the exercise overrides it
const SHARES: Array<[RegExp, number]> = [
  [/\b(plank|hold|hang\b|dead hang|l-?sit|crawl|burpee|jump|mountain climber|jack|sprint|carry|wall sit|hollow)\b/i, 0],
  [/\b(incline|knee|wall)\b.*push|push.*\b(incline|knee|wall)\b/i, 0.5],
  [/\bdecline\b.*push|push.*\bdecline\b/i, 0.7],
  [/push[\s-]?up/i, 0.64],
  [/\b(pull[\s-]?up|chin[\s-]?up|muscle[\s-]?up)\b/i, 1],
  [/\bdips?\b/i, 0.95],
  [/\b(inverted|australian)\b.*row|\bbody ?weight row/i, 0.6],
  [/\bcalf\b/i, 1],
  [/\b(pistol|squat|lunge|split squat|step[\s-]?up|bulgarian)\b/i, 0.85],
  [/\b(glute bridge|hip thrust|hip raise)\b/i, 0.6],
  [/\b(nordic|glute ham)\b/i, 0.6],
  [/\b(back extension|hyperextension|superman)\b/i, 0.5],
  [/\b(leg raise|knee raise|toes to bar)\b/i, 0.3],
  [/\b(sit[\s-]?up|crunch|v-?up)\b/i, 0.3],
]

type BwExercise = Pick<Exercise, 'name' | 'equipment' | 'bwShare'>

/** The share the name suggests, or undefined when it says nothing. */
export const shareFromName = (name: string): number | undefined => SHARES.find(([re]) => re.test(name))?.[1]

/** Fraction of body weight a rep of this exercise moves (0 for weighted kit and for holds). */
export function bodyweightShare(e: BwExercise | undefined): number {
  if (!e || e.equipment !== 'bodyweight') return 0
  return e.bwShare ?? shareFromName(e.name) ?? 0
}

/** Weight actually moved in a set: added weight plus the bodyweight share recorded with it. */
export const load = (set: Pick<SetEntry, 'weight' | 'bw'>): number => set.weight + (set.bw ?? 0)

/** Body weight counted for one set of this exercise, rounded to 0.1 kg (undefined when it doesn't apply). */
export function bodyweightFor(e: BwExercise | undefined, bodyKg: number | undefined): number | undefined {
  const share = bodyweightShare(e)
  return share && bodyKg ? Math.round(share * bodyKg * 10) / 10 : undefined
}

/** Fill in `bw` on completed sets of bodyweight exercises that don't have it yet (new sets, or logs from before). */
export function stampBodyweight(s: Session, exercises: Record<string, Exercise | undefined>, bodyKg: number | undefined): Session {
  if (!bodyKg) return s
  let changed = false
  const next = s.exercises.map((ex) => {
    const bw = bodyweightFor(exercises[ex.exerciseId], bodyKg)
    if (!bw || !ex.sets.some((x) => x.done && x.bw === undefined)) return ex
    changed = true
    return { ...ex, sets: ex.sets.map((x) => (x.done && x.bw === undefined ? { ...x, bw } : x)) }
  })
  return changed ? { ...s, exercises: next } : s
}

/**
 * An exercise changed type or share: bring its logged sets along. Sets that already recorded body weight are
 * scaled (keeping what you weighed that day); the rest use today's body weight; weighted kit carries none.
 */
export function restampBodyweight(s: Session, before: Exercise, after: Exercise, bodyKg: number | undefined): Session {
  const was = bodyweightShare(before)
  const now = bodyweightShare(after)
  if (was === now || !s.exercises.some((e) => e.exerciseId === after.id)) return s
  const bwOf = (x: SetEntry): number | undefined => {
    if (!now || !x.done) return undefined
    return x.bw && was ? Math.round(((x.bw * now) / was) * 10) / 10 : bodyweightFor(after, bodyKg)
  }
  return {
    ...s,
    exercises: s.exercises.map((e) => (e.exerciseId === after.id ? { ...e, sets: e.sets.map((x) => ({ ...x, bw: bwOf(x) })) } : e)),
  }
}
