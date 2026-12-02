import type { Exercise, MuscleId, Session } from '../types'
import { MUSCLES } from './muscles'
import { STAPLE_IDS } from '../data/exercises'

/**
 * Superset partner picks, the way coaches pair them: opposite muscles first (push/pull, biceps/triceps,
 * quads/hamstrings…), so one side rests while the other works and neither gets weaker. On top of that:
 * what you've paired with this exercise before, what's already in today's workout, the same equipment
 * or station (no walking across the gym), and lifts you actually do. Same-muscle partners and heavy
 * barbell lifts are pushed down: they tire you out for the main set.
 */

// ponytail: hand-written antagonist table; good enough for the 15 muscle groups we track
const OPPOSITE: Partial<Record<MuscleId, MuscleId[]>> = {
  chest: ['upper-back'],
  'upper-back': ['chest', 'deltoids'],
  deltoids: ['upper-back'],
  trapezius: ['chest'],
  biceps: ['triceps'],
  triceps: ['biceps'],
  forearm: ['triceps'],
  quadriceps: ['hamstring'],
  hamstring: ['quadriceps'],
  gluteal: ['quadriceps', 'abs'],
  adductors: ['gluteal'],
  calves: ['abs'],
  abs: ['lower-back', 'calves'],
  obliques: ['lower-back'],
  'lower-back': ['abs'],
}

export interface SupersetPick {
  id: string
  reason: string
}

interface Context {
  /** exercise ids already in the running workout */
  inWorkout?: string[]
  /** finished workouts, for "paired before" and familiarity */
  sessions?: Session[]
  limit?: number
}

/** How many times each exercise was done as a superset straight after `baseId`. */
function pairedBefore(baseId: string, sessions: Session[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const s of sessions) {
    const owner = new Map<string, string>() // set id → exercise id
    for (const e of s.exercises) for (const set of e.sets) owner.set(set.id, e.exerciseId)
    for (const e of s.exercises)
      for (const set of e.sets)
        if (set.pairedWith && owner.get(set.pairedWith) === baseId && e.exerciseId !== baseId) out.set(e.exerciseId, (out.get(e.exerciseId) ?? 0) + 1)
  }
  return out
}

/** How many workouts each exercise appears in (familiar lifts rank a little higher). */
function familiarity(sessions: Session[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const s of sessions) for (const id of new Set(s.exercises.map((e) => e.exerciseId))) out.set(id, (out.get(id) ?? 0) + 1)
  return out
}

const names = (ms: MuscleId[]) => [...new Set(ms.map((m) => MUSCLES[m]?.name).filter(Boolean))].join(' & ')

export function supersetPicks(base: Exercise, library: Exercise[], ctx: Context = {}): SupersetPick[] {
  const sessions = ctx.sessions ?? []
  const inWorkout = new Set(ctx.inWorkout ?? [])
  const before = pairedBefore(base.id, sessions)
  const used = familiarity(sessions)
  const want = new Set(base.primary.flatMap((m) => OPPOSITE[m] ?? []))
  const main = new Set(OPPOSITE[base.primary[0]] ?? []) // opposite of the main muscle counts most
  const own = new Set(base.primary)

  const scored = library
    .filter((c) => c.id !== base.id)
    .map((c) => {
      const times = before.get(c.id) ?? 0
      const opposite = c.primary.filter((m) => want.has(m))
      const clash = c.primary.some((m) => own.has(m))
      let score = 0
      let reason = ''
      if (times) {
        score += 100 + times * 10
        reason = times > 1 ? `You’ve paired these ${times} times` : 'You’ve paired these before'
      }
      if (opposite.length) {
        score += opposite.some((m) => main.has(m)) ? 55 : 40
        reason ||= `Opposite muscles: ${names(base.primary)} ↔ ${names(opposite)}`
      } else if (!clash && c.primary.length) {
        score += 8 // a different muscle still works, just not as cleanly
        reason ||= `Different muscle: ${names(c.primary)}`
      }
      if (clash && !times) score -= 60 // same muscle: the main set suffers
      if (inWorkout.has(c.id)) {
        score += 20
        reason = reason && !times ? `${reason} · in this workout` : reason || 'In this workout'
      }
      if (c.equipment === base.equipment && c.equipment !== 'barbell') {
        score += 10
        if (!times && opposite.length && !inWorkout.has(c.id)) reason += ` · same ${c.equipment === 'bodyweight' ? 'spot' : c.equipment}`
      }
      if (c.equipment === 'barbell') score -= 35 // heavy barbell setups make poor fillers
      if (STAPLE_IDS.has(c.id)) score += 25 // proven, everyday gym lifts first
      if (/^band\b/i.test(c.name)) score -= 12 // bands are rarely what's to hand in a gym
      score += Math.min(12, (used.get(c.id) ?? 0) * 2)
      return { id: c.id, reason, score, name: c.name }
    })
    .filter((x) => x.score > 0 && x.reason)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))

  return scored.slice(0, ctx.limit ?? 6).map(({ id, reason }) => ({ id, reason }))
}
