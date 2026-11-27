import type { Exercise, Profile, Routine, RoutineExercise, Session } from '../types'
import { uid } from '../lib/format'

const rx = (exerciseId: string, sets = 3, reps = 10): RoutineExercise => ({ exerciseId, sets, reps })

export const DEFAULT_PROFILE: Profile = {
  name: 'Athlete',
  weeklyGoal: 4,
  theme: 'dark',
  accent: 'yellow',
  restSeconds: 90,
  bodyModel: 'male',
}

export function starterRoutines(): Routine[] {
  return [
    {
      id: uid(),
      name: 'Back bicep',
      color: 'yellow',
      exercises: [rx('lat-pulldown'), rx('barbell-row', 3, 8), rx('seated-cable-row'), rx('face-pull', 3, 15), rx('barbell-curl'), rx('hammer-curl'), rx('incline-db-curl', 3, 12)],
    },
    {
      id: uid(),
      name: 'Lower 1',
      color: 'green',
      exercises: [rx('squat', 4, 6), rx('romanian-deadlift', 3, 8), rx('leg-extension', 3, 12), rx('leg-curl', 3, 12), rx('standing-calf-raise', 4, 12)],
    },
    {
      id: uid(),
      name: 'Lower2',
      color: 'red',
      exercises: [rx('leg-press'), rx('hip-thrust', 3, 8), rx('bulgarian-split-squat'), rx('seated-leg-curl', 3, 12), rx('seated-calf-raise', 4, 15)],
    },
    {
      id: uid(),
      name: 'Upper2',
      color: 'blue',
      exercises: [rx('incline-db-press', 3, 8), rx('machine-chest-press'), rx('db-shoulder-press'), rx('lateral-raise', 3, 15), rx('cable-fly', 3, 12), rx('tricep-pushdown', 3, 12), rx('overhead-tricep-ext', 3, 12)],
    },
  ]
}

const BASE_KG: Record<string, number> = { barbell: 60, dumbbell: 20, machine: 55, cable: 35, bodyweight: 0, kettlebell: 16, other: 20 }

/** ~5 weeks of plausible progressive history so the heat map and charts have something to show. */
export function demoSessions(routines: Routine[], exercises: Record<string, Exercise>, now: number): Session[] {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const sessions: Session[] = []
  const dayOffsets = [35, 33, 31, 29, 28, 26, 24, 22, 21, 19, 17, 15, 14, 12, 10, 8, 7, 5, 3, 1]

  dayOffsets.forEach((daysAgo, i) => {
    const routine = routines[i % routines.length]
    const start = new Date(now - daysAgo * 864e5)
    start.setHours(17 + Math.floor(rand() * 3), Math.floor(rand() * 60), 0, 0)
    let t = start.getTime() + 5 * 60e3
    const progress = 1 + (dayOffsets.length - i) * -0.006 + 0.12
    const sessionExercises = routine.exercises.map((re) => {
      const ex = exercises[re.exerciseId]
      const base = BASE_KG[ex?.equipment ?? 'other'] * progress
      const sets = Array.from({ length: re.sets }, () => {
        t += (90 + rand() * 80) * 1000
        const weight = base ? Math.round((base * (0.95 + rand() * 0.1)) / 2.5) * 2.5 : 0
        return { id: uid(), weight, reps: Math.max(5, re.reps + Math.round(rand() * 2 - 1)), done: true, completedAt: t }
      })
      t += 60e3
      return { id: uid(), exerciseId: re.exerciseId, sets }
    })
    sessions.push({ id: uid(), name: routine.name, routineId: routine.id, startedAt: start.getTime(), endedAt: t + 3 * 60e3, exercises: sessionExercises })
  })
  return sessions
}
