import type { Exercise, MuscleId, Profile, Routine, Session, SetEntry, WorkoutRating } from '../types'
import { MUSCLES, MUSCLE_IDS, GROUP_LABEL, type MuscleGroup } from './muscles'
import { load } from './bodyweight'
import { EFFORT, hasWork } from './effort'

export const HOUR = 36e5
export const DAY = 24 * HOUR
const LOOKBACK = 7 * DAY
const SECONDARY = 0.5
// load of bodyweight moves when the profile has no body weight
const BODYWEIGHT_KG = 70

/**
 * Recovery model, without sleep or HRV data (we only see training): each hard set adds fatigue to the muscles
 * it trains, and that fatigue clears exponentially. On top of the base half-life per muscle (bigger,
 * eccentric-loaded muscles clear slower), the evidence-backed modifiers below adjust how much fatigue a set
 * leaves and how fast this lifter clears it.
 *
 * - Proximity to failure: sets taken to failure need roughly a day longer to recover neuromuscular
 *   performance than the same work stopped short (Morán-Navarro et al., 2017, Eur J Appl Physiol).
 * - Eccentric / lengthened loading damages muscle more and recovers slower (Proske & Morgan, 2001,
 *   J Physiol): RDLs, lunges, split squats, Nordics, deep flyes.
 * - Novelty (the repeated-bout effect): an unfamiliar exercise causes far more damage than a practised one,
 *   and one bout protects for weeks (McHugh, 2003, Scand J Med Sci Sports).
 * - Session effort (session-RPE, Foster et al., 2001, J Strength Cond Res): your 1–6 workout rating scales it.
 * - Age: recovery slows from the 30s on (Fell & Williams, 2008, J Aging Phys Act).
 * - Sex: women typically recover faster from equal relative fatigue (Hunter, 2014, Exerc Sport Sci Rev).
 * - Training status: trained lifters take less damage and clear it faster (repeated-bout effect).
 */
export interface RecoveryProfile {
  age?: number
  sex?: 'male' | 'female'
  experience?: Profile['experience']
  weightKg?: number
}

/** How fast this lifter clears fatigue, as a multiplier on every muscle's half-life (>1 = slower). */
export function halfLifeScale(p: RecoveryProfile = {}): number {
  const age = p.age ? clamp(1 + 0.012 * (p.age - 30), 0.94, 1.4) : 1
  const sex = p.sex === 'female' ? 0.9 : 1
  const xp = p.experience === 'beginner' ? 1.15 : p.experience === 'advanced' ? 0.9 : 1
  return clamp(age * sex * xp, 0.75, 1.6)
}

// exercises that load the muscle hard while it lengthens: more damage, slower recovery
const ECCENTRIC = /romanian|rdl|stiff leg|good morning|nordic|lunge|split squat|step up|deficit|pullover|fly(es)?\b|flyes|pec deck|glute ham|negative/i
/** Extra fatigue from the exercise itself (eccentric / lengthened loading). */
export function exerciseStress(ex: Pick<Exercise, 'name'>): number {
  return ECCENTRIC.test(ex.name) ? 1.15 : 1
}
/** Extra fatigue from a set's type: failure and drop sets go past where a straight set stops. */
export function setTypeStress(set: Pick<SetEntry, 'tag' | 'effort'>): number {
  if (set.tag === 'drop') return 1.12
  if (set.tag === 'failure' && !set.effort) return 1.12
  return 1
}
/** Session-RPE: the workout rating scales how taxing the whole session was. */
export function ratingStress(r?: WorkoutRating): number {
  return r ? [0, 0.86, 0.93, 1, 1.07, 1.15, 1.24][r] : 1
}
const NOVEL_GAP = 28 * DAY // not done in 4 weeks: the repeated-bout protection has worn off
const NOVEL = 1.3

export type MuscleState = 'recovered' | 'fatigued' | 'depleted' | 'fresh'

export interface MuscleStatus {
  id: MuscleId
  name: string
  /** 0–100 freshness */
  pct: number
  state: MuscleState
  /** hours until ≥80% */
  readyInH: number
  lastTrained?: number
  /** effective sets in last 7 days (secondary counts half) */
  weeklySets: number
  /** kg moved in last 7 days, role-weighted */
  weeklyLoad: number
}

export interface CompletedSet {
  session: Session
  exerciseId: string
  set: SetEntry
  t: number
}

/** Epley estimated 1RM. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0
  if (reps === 1) return weight
  return weight * (1 + Math.min(reps, 15) / 30)
}

export function completedSets(sessions: Session[], from = -Infinity, to = Infinity): CompletedSet[] {
  const out: CompletedSet[] = []
  for (const session of sessions) {
    for (const ex of session.exercises) {
      for (const set of ex.sets) {
        if (!set.done) continue
        const t = set.completedAt ?? session.startedAt
        if (t > from && t <= to) out.push({ session, exerciseId: ex.exerciseId, set, t })
      }
    }
  }
  return out
}

export function bestE1RMs(sessions: Session[], before = Infinity): Map<string, number> {
  const best = new Map<string, number>()
  for (const { exerciseId, set } of completedSets(sessions, -Infinity, before)) {
    if (set.warmup) continue
    const v = e1rm(set.weight, set.reps)
    if (v > (best.get(exerciseId) ?? 0)) best.set(exerciseId, v)
  }
  return best
}

/**
 * How hard one set was, ~0.5–1.1. Weighted sets: closeness to the lifter's best e1RM.
 * Bodyweight sets: rep count proxy. Warm-ups don't count.
 */
export function setEffort(set: SetEntry, bestE1RM: number): number {
  if (set.warmup || !hasWork(set)) return 0
  // a logged closeness-to-failure beats any proxy
  if (set.effort) return EFFORT[set.effort].factor
  if (set.weight > 0 && bestE1RM > 0) {
    return clamp(0.55 + 0.5 * (e1rm(set.weight, set.reps) / bestE1RM), 0.5, 1.1)
  }
  return clamp(0.4 + set.reps / 20, 0.4, 1)
}

function roles(ex: Exercise): Array<[MuscleId, number]> {
  return [...ex.primary.map((m) => [m, 1] as [MuscleId, number]), ...ex.secondary.map((m) => [m, SECONDARY] as [MuscleId, number])]
}

function zeroes(): Record<MuscleId, number> {
  return Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>
}

/** When each exercise was done (session start times, oldest first), for the novelty check. */
function exerciseDates(sessions: Session[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const s of sessions) for (const e of s.exercises) if (e.sets.some((x) => x.done)) m.set(e.exerciseId, [...(m.get(e.exerciseId) ?? []), s.startedAt])
  for (const v of m.values()) v.sort((a, b) => a - b)
  return m
}
/** True when the exercise wasn't done in the 4 weeks before this session (history must reach back that far). */
function isNovel(dates: number[] | undefined, sessionStart: number, firstEver: number): boolean {
  if (sessionStart - firstEver < NOVEL_GAP) return false // too little history to tell new from unlogged
  const prev = (dates ?? []).filter((t) => t < sessionStart).pop()
  return prev === undefined || sessionStart - prev > NOVEL_GAP
}

/** Remaining fatigue per muscle at time `at`, in "effective hard sets" units (exponential decay). */
export function muscleFatigue(sessions: Session[], exercises: Record<string, Exercise>, at: number, profile: RecoveryProfile = {}): Record<MuscleId, number> {
  const best = bestE1RMs(sessions, at)
  const scale = halfLifeScale(profile)
  const dates = exerciseDates(sessions)
  const firstEver = Math.min(Infinity, ...sessions.map((s) => s.startedAt))
  const f = zeroes()
  for (const { session, exerciseId, set, t } of completedSets(sessions, at - LOOKBACK, at)) {
    const ex = exercises[exerciseId]
    if (!ex) continue
    const stress =
      setEffort(set, best.get(exerciseId) ?? 0) *
      setTypeStress(set) *
      exerciseStress(ex) *
      ratingStress(session.rating) *
      (isNovel(dates.get(exerciseId), session.startedAt, firstEver) ? NOVEL : 1)
    for (const [m, w] of roles(ex)) {
      f[m] += w * stress * Math.pow(2, -(at - t) / (MUSCLES[m].halfLife * scale * HOUR))
    }
  }
  return f
}

export function stateFor(pct: number): MuscleState {
  if (pct >= 80) return 'recovered'
  if (pct >= 50) return 'fatigued'
  return 'depleted'
}

/** The profile fields the recovery model reads. */
export function recoveryProfile(p: Pick<Profile, 'age' | 'bodyModel' | 'experience' | 'weightKg'>): RecoveryProfile {
  return { age: p.age, sex: p.bodyModel, experience: p.experience, weightKg: p.weightKg }
}

/** Workouts needed before HEVY trusts its read of you enough to make suggestions. */
export const CALIBRATION_SESSIONS = 3

export interface Calibration {
  done: number
  needed: number
  calibrated: boolean
}

export function calibration(sessions: Session[]): Calibration {
  const done = sessions.filter((s) => s.endedAt && s.exercises.some((e) => e.sets.some((x) => x.done && !x.warmup))).length
  return { done: Math.min(done, CALIBRATION_SESSIONS), needed: CALIBRATION_SESSIONS, calibrated: done >= CALIBRATION_SESSIONS }
}

const CAL_WINDOW = 42 * DAY

/**
 * Personal capacity per muscle: how much work *this* lifter typically puts through it in one session.
 * A normal session for you then drains a muscle by a similar amount whether you do 6 sets or 16.
 * Needs ≥2 sessions hitting the muscle in the last 6 weeks; otherwise the population default is used.
 * Effort per set is already relative to your own best e1RM (setEffort), so strength level is baked in too.
 */
export function personalCapacity(sessions: Session[], exercises: Record<string, Exercise>, at: number): Record<MuscleId, number> {
  const perSession = new Map<MuscleId, number[]>()
  for (const s of sessions) {
    if (s.startedAt > at || s.startedAt < at - CAL_WINDOW) continue
    const load = zeroes()
    for (const e of s.exercises) {
      const ex = exercises[e.exerciseId]
      if (!ex) continue
      const working = e.sets.filter((x) => x.done && !x.warmup).length
      for (const [m, w] of roles(ex)) load[m] += w * working
    }
    for (const m of MUSCLE_IDS) if (load[m] > 0) perSession.set(m, [...(perSession.get(m) ?? []), load[m]])
  }
  return Object.fromEntries(
    MUSCLE_IDS.map((m) => {
      const base = MUSCLES[m].capacity
      const xs = (perSession.get(m) ?? []).sort((a, b) => a - b)
      if (xs.length < 2) return [m, base]
      const median = xs[Math.floor(xs.length / 2)]
      return [m, clamp(median * 1.25, base * 0.6, base * 1.6)]
    }),
  ) as Record<MuscleId, number>
}

export function analyzeMuscles(sessions: Session[], exercises: Record<string, Exercise>, at: number, profile: RecoveryProfile = {}): MuscleStatus[] {
  const fatigue = muscleFatigue(sessions, exercises, at, profile)
  const scale = halfLifeScale(profile)
  const bw = profile.weightKg ?? BODYWEIGHT_KG
  const caps = personalCapacity(sessions, exercises, at)
  const weeklySets = zeroes()
  const weeklyLoad = zeroes()
  const last: Partial<Record<MuscleId, number>> = {}

  for (const { exerciseId, set, t } of completedSets(sessions, -Infinity, at)) {
    const ex = exercises[exerciseId]
    if (!ex || set.warmup) continue
    for (const m of ex.primary) last[m] = Math.max(last[m] ?? 0, t)
    if (t <= at - LOOKBACK) continue
    for (const [m, w] of roles(ex)) {
      weeklySets[m] += w
      weeklyLoad[m] += w * (load(set) > 0 ? load(set) : bw) * set.reps
    }
  }

  return MUSCLE_IDS.map((id) => {
    const { halfLife, name } = MUSCLES[id]
    const capacity = caps[id]
    const ratio = fatigue[id] / capacity
    const pct = Math.round(100 * (1 - Math.min(1, ratio)))
    const untouched = ratio < 0.02
    return {
      id,
      name,
      pct,
      state: untouched ? 'fresh' : stateFor(pct),
      readyInH: ratio <= 0.2 ? 0 : Math.ceil(halfLife * scale * Math.log2(ratio / 0.2)),
      lastTrained: last[id],
      weeklySets: Math.round(weeklySets[id] * 10) / 10,
      weeklyLoad: Math.round(weeklyLoad[id]),
    }
  })
}

export interface Readiness {
  label: string
  score: number
  routineId?: string
}

/**
 * Best thing to train now: the routine whose target muscles are freshest; falls back to a split group.
 * Returns null until the user is calibrated — no guessing for brand-new accounts.
 */
export function suggestNext(statuses: MuscleStatus[], routines: Routine[], exercises: Record<string, Exercise>, calibrated = true): Readiness | null {
  if (!calibrated) return null
  const pct = Object.fromEntries(statuses.map((s) => [s.id, s.pct])) as Record<MuscleId, number>

  let best: Readiness | undefined
  for (const r of routines) {
    let sum = 0
    let weight = 0
    for (const re of r.exercises) {
      const ex = exercises[re.exerciseId]
      if (!ex) continue
      for (const [m, w] of roles(ex)) {
        sum += pct[m] * w * re.sets
        weight += w * re.sets
      }
    }
    if (!weight) continue
    const score = Math.round(sum / weight)
    if (!best || score > best.score) best = { label: r.name, score, routineId: r.id }
  }
  if (best) return best

  const groups: MuscleGroup[] = ['legs', 'push', 'pull', 'core']
  return groups
    .map((g) => {
      const ms = statuses.filter((s) => MUSCLES[s.id].group === g)
      return { label: GROUP_LABEL[g], score: Math.round(ms.reduce((a, s) => a + s.pct, 0) / ms.length) }
    })
    .sort((a, b) => b.score - a.score)[0]
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}
