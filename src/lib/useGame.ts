import { useStore } from '../store'
import { playerGame, type Game } from '../brain/game'
import { startOfDay } from '../brain/stats'
import { weightUnit } from './units'
import type { Exercise, Session } from '../types'

let memo: { sessions: Session[]; exercises: Exercise[]; goal: number; day: number; unit: string; game: Game } | undefined

/** Level, badges and this week's challenges. Worked out once per change of the log, however many screens show it. */
export function useGame(now = Date.now()): Game {
  const sessions = useStore((s) => s.sessions)
  const exercises = useStore((s) => s.exercises)
  const goal = useStore((s) => s.profile.weeklyGoal)
  const day = startOfDay(now)
  const unit = weightUnit() // challenge texts carry it
  if (memo?.sessions !== sessions || memo.exercises !== exercises || memo.goal !== goal || memo.day !== day || memo.unit !== unit) {
    memo = { sessions, exercises, goal, day, unit, game: playerGame(sessions, Object.fromEntries(exercises.map((e) => [e.id, e])), goal, now) }
  }
  return memo.game
}
