import type { Exercise, MuscleId, Session } from '../types'
import { load } from './bodyweight'
import { e1rm } from './recovery'
import { addDays, startOfWeek, weeklyStreak } from './stats'
import { fmtVolume } from '../lib/units'

/**
 * Levels, badges and weekly challenges. Everything is worked out from the log itself, so past workouts count
 * from day one, an edit or a restore is always right, and nothing extra is stored.
 */

const XP_SET = 10
const XP_RECORD = 30
const XP_WORKOUT = 40
const XP_CHALLENGE = 100
/** fewer sets than this is a quick log, not a workout (no workout XP) */
const REAL_WORKOUT = 5

// ---------- levels ----------

/** XP needed to reach a level: quick at first, slower later (level 10 is about 6 weeks, level 20 half a year). */
export const xpFor = (level: number): number => 75 * level * (level - 1)

const RANKS: Array<[number, string]> = [
  [40, 'Immortal'],
  [30, 'Legend'],
  [20, 'Titan'],
  [15, 'Steel'],
  [10, 'Iron'],
  [5, 'Lifter'],
  [1, 'Rookie'],
]

export interface Level {
  level: number
  rank: string
  /** XP into this level, and how much the level takes */
  into: number
  need: number
}

export function levelAt(xp: number): Level {
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 75)) / 2))
  if (xpFor(level + 1) <= xp) level++ // floating point can land just under the line
  return {
    level,
    rank: RANKS.find(([from]) => level >= from)![1],
    into: Math.max(0, Math.round(xp - xpFor(level))),
    need: xpFor(level + 1) - xpFor(level),
  }
}

// ---------- weekly tallies ----------

type Group = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core'
const GROUP: Record<MuscleId, Group> = {
  quadriceps: 'legs',
  hamstring: 'legs',
  gluteal: 'legs',
  adductors: 'legs',
  calves: 'legs',
  'upper-back': 'back',
  trapezius: 'back',
  'lower-back': 'back',
  chest: 'chest',
  deltoids: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearm: 'arms',
  abs: 'core',
  obliques: 'core',
}

interface Week {
  sets: number
  reps: number
  volume: number
  records: number
  /** exercises done for the first time ever */
  firsts: number
  rated: number
  biggest: number
  groups: Partial<Record<Group, number>>
  muscles: Set<MuscleId>
}
const emptyWeek = (): Week => ({ sets: 0, reps: 0, volume: 0, records: 0, firsts: 0, rated: 0, biggest: 0, groups: {}, muscles: new Set() })

// ---------- challenges ----------

export interface Challenge {
  id: string
  title: string
  have: number
  target: number
  /** progress as text: "12 / 40" */
  progress: string
  done: boolean
}

interface Quest {
  id: string
  have: (w: Week) => number
  target: (before: Week[]) => number
  title: (target: number) => string
  show?: (n: number) => string
}

/** A bit more than your usual week, on a round number. */
const beat = (before: Week[], pick: (w: Week) => number, step: number, least: number): number => {
  const active = before.filter((w) => w.sets > 0)
  const usual = active.length ? active.reduce((a, w) => a + pick(w), 0) / active.length : 0
  return Math.max(least, Math.ceil((usual * 1.05) / step) * step)
}
const train = (group: Group, name: string, target: number): Quest => ({
  id: group,
  have: (w) => w.groups[group] ?? 0,
  target: () => target,
  title: (n) => `Do ${n} ${name} sets`,
})

// one from each row a week: raw work, a body part, something different
const QUESTS: Quest[][] = [
  [
    { id: 'sets', have: (w) => w.sets, target: (b) => beat(b, (w) => w.sets, 5, 20), title: (n) => `Finish ${n} sets` },
    { id: 'volume', have: (w) => w.volume, target: (b) => beat(b, (w) => w.volume, 500, 2000), title: (n) => `Lift ${fmtVolume(n)} in total`, show: fmtVolume },
    { id: 'reps', have: (w) => w.reps, target: (b) => beat(b, (w) => w.reps, 25, 200), title: (n) => `Do ${n.toLocaleString('en-US')} reps` },
  ],
  [
    train('legs', 'leg', 12),
    train('back', 'back', 10),
    train('chest', 'chest', 8),
    train('arms', 'arm', 12),
    train('shoulders', 'shoulder', 8),
    train('core', 'core', 6),
  ],
  [
    { id: 'records', have: (w) => w.records, target: () => 2, title: (n) => `Set ${n} new records` },
    { id: 'new', have: (w) => w.firsts, target: () => 1, title: () => 'Try a new exercise' },
    { id: 'big', have: (w) => w.biggest, target: () => 18, title: (n) => `Do ${n} sets in one workout` },
    { id: 'rate', have: (w) => w.rated, target: () => 2, title: (n) => `Rate ${n} workouts` },
    { id: 'muscles', have: (w) => w.muscles.size, target: () => 9, title: (n) => `Train ${n} different muscles` },
  ],
]

function challengesOf(week: number, w: Week, before: Week[]): Challenge[] {
  const n = Math.round(week / (7 * 864e5)) // rounding absorbs daylight-saving hours
  return QUESTS.map((row) => {
    const q = row[n % row.length]
    const target = q.target(before)
    const have = q.have(w)
    const show = q.show ?? ((v: number) => Math.round(v).toLocaleString('en-US'))
    return { id: q.id, title: q.title(target), have, target, progress: `${show(Math.min(have, target))} / ${show(target)}`, done: have >= target }
  })
}

// ---------- badges ----------

export type BadgeId = 'workouts' | 'streak' | 'volume' | 'records' | 'reps' | 'hours' | 'early' | 'night' | 'variety' | 'balance' | 'big' | 'challenges'
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Diamond'] as const

interface BadgeDef {
  id: BadgeId
  name: string
  goals: [number, number, number, number]
  /** what the next tier takes: "Train 25 times" */
  ask: (n: number) => string
}
const many = (n: number) => n.toLocaleString('en-US')

const BADGES: BadgeDef[] = [
  { id: 'workouts', name: 'Regular', goals: [5, 25, 100, 250], ask: (n) => `Finish ${many(n)} workouts` },
  { id: 'streak', name: 'On Fire', goals: [2, 6, 12, 26], ask: (n) => `Hit your weekly goal ${n} weeks in a row` },
  { id: 'volume', name: 'Heavy Mover', goals: [10_000, 100_000, 500_000, 1_000_000], ask: (n) => `Lift ${fmtVolume(n)} in total` },
  { id: 'records', name: 'Record Breaker', goals: [3, 25, 75, 200], ask: (n) => `Set ${many(n)} records` },
  { id: 'reps', name: 'Rep Machine', goals: [500, 5_000, 25_000, 100_000], ask: (n) => `Do ${many(n)} reps` },
  { id: 'hours', name: 'Time Under Iron', goals: [5, 25, 100, 300], ask: (n) => `Train for ${n} hours` },
  { id: 'early', name: 'Early Bird', goals: [1, 10, 30, 75], ask: (n) => (n === 1 ? 'Start a workout before 8 AM' : `Start ${n} workouts before 8 AM`) },
  { id: 'night', name: 'Night Owl', goals: [1, 10, 30, 75], ask: (n) => (n === 1 ? 'Start a workout after 9 PM' : `Start ${n} workouts after 9 PM`) },
  { id: 'variety', name: 'Explorer', goals: [10, 25, 50, 100], ask: (n) => `Do ${n} different exercises` },
  { id: 'balance', name: 'Full Body', goals: [6, 9, 12, 14], ask: (n) => `Train ${n} muscles in one week` },
  { id: 'big', name: 'Marathon', goals: [15, 20, 25, 30], ask: (n) => `Do ${n} sets in one workout` },
  { id: 'challenges', name: 'Challenger', goals: [3, 15, 50, 150], ask: (n) => `Complete ${n} weekly challenges` },
]

export interface Badge {
  id: BadgeId
  name: string
  /** 0 = locked, 1 Bronze … 4 Diamond */
  tier: 0 | 1 | 2 | 3 | 4
  have: number
  /** goal of the next tier (the last one once everything is earned) */
  goal: number
  /** what to do for the next tier; when Diamond, what earned it */
  ask: string
  goals: BadgeDef['goals']
}

export interface Game {
  xp: number
  level: Level
  badges: Badge[]
  /** this week's three */
  challenges: Challenge[]
}

/** One pass over the log, oldest first. */
export function playerGame(sessions: Session[], exercises: Record<string, Exercise | undefined>, weeklyGoal: number, now: number): Game {
  const best = new Map<string, number>()
  const seen = new Set<string>()
  const weeks = new Map<number, Week>()
  const total = { workouts: 0, volume: 0, records: 0, reps: 0, ms: 0, early: 0, night: 0, big: 0 }
  let xp = 0

  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const key = startOfWeek(s.startedAt)
    const w = weeks.get(key) ?? emptyWeek()
    weeks.set(key, w)
    let sets = 0
    let records = 0
    const tops = new Map<string, number>()
    for (const ex of s.exercises) {
      const done = ex.sets.filter((x) => x.done)
      if (!done.length) continue
      const e = exercises[ex.exerciseId]
      if (!seen.has(ex.exerciseId)) {
        seen.add(ex.exerciseId)
        w.firsts++
      }
      const working = done.filter((x) => !x.warmup)
      sets += done.length
      for (const g of new Set(e?.primary.map((m) => GROUP[m]))) w.groups[g] = (w.groups[g] ?? 0) + working.length
      if (working.length) e?.primary.forEach((m) => w.muscles.add(m))
      for (const x of done) {
        const kg = load(x) * x.reps
        w.reps += x.reps
        w.volume += kg
        total.reps += x.reps
        total.volume += kg
      }
      tops.set(ex.exerciseId, Math.max(tops.get(ex.exerciseId) ?? 0, ...working.map((x) => e1rm(load(x), x.reps))))
    }
    for (const [id, top] of tops) {
      const prev = best.get(id) ?? 0
      if (prev > 0 && top > prev) records++
      best.set(id, Math.max(prev, top))
    }
    w.sets += sets
    w.records += records
    w.biggest = Math.max(w.biggest, sets)
    if (s.rating) w.rated++
    total.records += records
    total.big = Math.max(total.big, sets)
    total.ms += Math.max(0, (s.endedAt ?? s.startedAt) - s.startedAt)
    if (sets >= REAL_WORKOUT) {
      total.workouts++
      const h = new Date(s.startedAt).getHours()
      if (h >= 4 && h < 8) total.early++
      if (h >= 21 || h < 4) total.night++
    }
    xp += sets * XP_SET + records * XP_RECORD + (sets >= REAL_WORKOUT ? XP_WORKOUT : 0)
  }

  const quests = (week: number) =>
    challengesOf(
      week,
      weeks.get(week) ?? emptyWeek(),
      [1, 2, 3, 4].map((n) => weeks.get(startOfWeek(addDays(week, -7 * n))) ?? emptyWeek()),
    )
  const won = [...weeks.keys()].reduce((n, week) => n + quests(week).filter((c) => c.done).length, 0)
  xp += won * XP_CHALLENGE

  const have: Record<BadgeId, number> = {
    workouts: total.workouts,
    streak: weeklyStreak(sessions, weeklyGoal, now).best,
    volume: total.volume,
    records: total.records,
    reps: total.reps,
    hours: total.ms / 36e5,
    early: total.early,
    night: total.night,
    variety: seen.size,
    balance: Math.max(0, ...[...weeks.values()].map((w) => w.muscles.size)),
    big: total.big,
    challenges: won,
  }
  return {
    xp,
    level: levelAt(xp),
    challenges: quests(startOfWeek(now)),
    badges: BADGES.map(({ id, name, goals, ask }) => {
      const tier = goals.filter((g) => have[id] >= g).length as Badge['tier']
      const goal = goals[Math.min(tier, 3)]
      return { id, name, tier, have: have[id], goal, ask: ask(goal), goals }
    }),
  }
}

/** What one workout earned: the game with it against the game without it. */
export interface Earned {
  before: Game
  after: Game
  badges: Badge[]
  challenges: Challenge[]
}
export function earnedBy(id: string, sessions: Session[], exercises: Record<string, Exercise | undefined>, weeklyGoal: number, now: number): Earned {
  const before = playerGame(
    sessions.filter((s) => s.id !== id),
    exercises,
    weeklyGoal,
    now,
  )
  const after = playerGame(sessions, exercises, weeklyGoal, now)
  return {
    before,
    after,
    badges: after.badges.filter((b, i) => b.tier > before.badges[i].tier),
    challenges: after.challenges.filter((c, i) => c.done && !before.challenges[i].done),
  }
}

// ---------- "that's like lifting…" ----------

/** everyday weights in kg, rounded averages */
const THINGS: Array<[number, string, string]> = [
  [30, 'a big dog', 'big dogs'],
  [80, 'a washing machine', 'washing machines'],
  [200, 'a motorbike', 'motorbikes'],
  [300, 'a grizzly bear', 'grizzly bears'],
  [480, 'a grand piano', 'grand pianos'],
  [700, 'a dairy cow', 'dairy cows'],
  [1300, 'a small car', 'small cars'],
  [1500, 'a hippo', 'hippos'],
  [2300, 'a white rhino', 'white rhinos'],
  [5000, 'an elephant', 'elephants'],
  [7000, 'a T. rex', 'T. rexes'],
  [12000, 'a double-decker bus', 'double-decker buses'],
  [30000, 'a humpback whale', 'humpback whales'],
]

/** "3 grand pianos" for a workout's volume: always the same thing for the same workout. Undefined for tiny totals. */
export function likeLifting(kg: number, seed: string): string | undefined {
  const fits = THINGS.filter(([w]) => kg / w >= 0.95 && kg / w < 12)
  if (!fits.length) return kg >= 30 ? `${Math.round(kg / 30000)} humpback whales` : undefined
  const hash = [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const [w, one, more] = fits[hash % fits.length]
  const n = Math.round(kg / w)
  return n === 1 ? one : `${n} ${more}`
}
