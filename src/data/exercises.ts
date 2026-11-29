import type { Equipment, Exercise, MuscleId } from '../types'
import { libraryRows } from './exerciseLibrary'

type Row = [id: string, name: string, equipment: Equipment, primary: MuscleId[], secondary?: MuscleId[]]

const ROWS: Row[] = [
  // Chest
  ['bench-press', 'Bench Press', 'barbell', ['chest'], ['triceps', 'deltoids']],
  ['incline-bench-press', 'Incline Bench Press', 'barbell', ['chest'], ['deltoids', 'triceps']],
  ['db-bench-press', 'Dumbbell Bench Press', 'dumbbell', ['chest'], ['triceps', 'deltoids']],
  ['incline-db-press', 'Incline Dumbbell Press', 'dumbbell', ['chest'], ['deltoids', 'triceps']],
  ['machine-chest-press', 'Machine Chest Press', 'machine', ['chest'], ['triceps']],
  ['cable-fly', 'Cable Fly', 'cable', ['chest'], ['deltoids']],
  ['pec-deck', 'Pec Deck', 'machine', ['chest']],
  ['push-up', 'Push Up', 'bodyweight', ['chest'], ['triceps', 'deltoids', 'abs']],
  ['dips', 'Dips', 'bodyweight', ['chest', 'triceps'], ['deltoids']],
  // Back
  ['deadlift', 'Deadlift', 'barbell', ['lower-back', 'hamstring', 'gluteal'], ['upper-back', 'trapezius', 'forearm', 'quadriceps']],
  ['pull-up', 'Pull Up', 'bodyweight', ['upper-back'], ['biceps', 'forearm']],
  ['lat-pulldown', 'Lat Pulldown', 'cable', ['upper-back'], ['biceps']],
  ['barbell-row', 'Barbell Row', 'barbell', ['upper-back'], ['biceps', 'lower-back', 'trapezius']],
  ['db-row', 'Dumbbell Row', 'dumbbell', ['upper-back'], ['biceps', 'trapezius']],
  ['seated-cable-row', 'Seated Cable Row', 'cable', ['upper-back'], ['biceps', 'trapezius']],
  ['t-bar-row', 'T-Bar Row', 'barbell', ['upper-back'], ['biceps', 'trapezius', 'lower-back']],
  ['straight-arm-pulldown', 'Straight Arm Pulldown', 'cable', ['upper-back'], ['triceps']],
  ['shrug', 'Shrug', 'dumbbell', ['trapezius'], ['forearm']],
  ['back-extension', 'Back Extension', 'bodyweight', ['lower-back'], ['gluteal', 'hamstring']],
  // Shoulders
  ['overhead-press', 'Overhead Press', 'barbell', ['deltoids'], ['triceps', 'trapezius']],
  ['db-shoulder-press', 'Dumbbell Shoulder Press', 'dumbbell', ['deltoids'], ['triceps']],
  ['arnold-press', 'Arnold Press', 'dumbbell', ['deltoids'], ['triceps']],
  ['lateral-raise', 'Lateral Raise', 'dumbbell', ['deltoids']],
  ['cable-lateral-raise', 'Cable Lateral Raise', 'cable', ['deltoids']],
  ['rear-delt-fly', 'Rear Delt Fly', 'machine', ['deltoids'], ['upper-back']],
  ['face-pull', 'Face Pull', 'cable', ['deltoids'], ['trapezius', 'upper-back']],
  ['upright-row', 'Upright Row', 'barbell', ['deltoids', 'trapezius'], ['biceps']],
  // Arms
  ['barbell-curl', 'Barbell Curl', 'barbell', ['biceps'], ['forearm']],
  ['db-curl', 'Dumbbell Curl', 'dumbbell', ['biceps'], ['forearm']],
  ['hammer-curl', 'Hammer Curl', 'dumbbell', ['biceps', 'forearm']],
  ['preacher-curl', 'Preacher Curl', 'machine', ['biceps']],
  ['incline-db-curl', 'Incline Dumbbell Curl', 'dumbbell', ['biceps']],
  ['cable-curl', 'Cable Curl', 'cable', ['biceps'], ['forearm']],
  ['tricep-pushdown', 'Tricep Pushdown', 'cable', ['triceps']],
  ['overhead-tricep-ext', 'Overhead Tricep Extension', 'cable', ['triceps']],
  ['skull-crusher', 'Skull Crusher', 'barbell', ['triceps']],
  ['close-grip-bench', 'Close Grip Bench Press', 'barbell', ['triceps'], ['chest', 'deltoids']],
  ['wrist-curl', 'Wrist Curl', 'dumbbell', ['forearm']],
  // Legs
  ['squat', 'Back Squat', 'barbell', ['quadriceps', 'gluteal'], ['adductors', 'lower-back', 'hamstring']],
  ['front-squat', 'Front Squat', 'barbell', ['quadriceps'], ['gluteal', 'abs']],
  ['goblet-squat', 'Goblet Squat', 'dumbbell', ['quadriceps'], ['gluteal', 'adductors']],
  ['leg-press', 'Leg Press', 'machine', ['quadriceps'], ['gluteal', 'adductors']],
  ['hack-squat', 'Hack Squat', 'machine', ['quadriceps'], ['gluteal']],
  ['leg-extension', 'Leg Extension', 'machine', ['quadriceps']],
  ['romanian-deadlift', 'Romanian Deadlift', 'barbell', ['hamstring', 'gluteal'], ['lower-back', 'forearm']],
  ['leg-curl', 'Lying Leg Curl', 'machine', ['hamstring'], ['calves']],
  ['seated-leg-curl', 'Seated Leg Curl', 'machine', ['hamstring']],
  ['bulgarian-split-squat', 'Bulgarian Split Squat', 'dumbbell', ['quadriceps', 'gluteal'], ['adductors', 'hamstring']],
  ['walking-lunge', 'Walking Lunge', 'dumbbell', ['quadriceps', 'gluteal'], ['hamstring', 'adductors']],
  ['hip-thrust', 'Hip Thrust', 'barbell', ['gluteal'], ['hamstring']],
  ['adductor-machine', 'Hip Adduction', 'machine', ['adductors']],
  ['abductor-machine', 'Hip Abduction', 'machine', ['gluteal']],
  ['standing-calf-raise', 'Standing Calf Raise', 'machine', ['calves']],
  ['seated-calf-raise', 'Seated Calf Raise', 'machine', ['calves']],
  // Core
  ['crunch', 'Crunch', 'bodyweight', ['abs']],
  ['cable-crunch', 'Cable Crunch', 'cable', ['abs']],
  ['hanging-leg-raise', 'Hanging Leg Raise', 'bodyweight', ['abs'], ['obliques', 'forearm']],
  ['plank', 'Plank', 'bodyweight', ['abs'], ['obliques']],
  ['russian-twist', 'Russian Twist', 'bodyweight', ['obliques'], ['abs']],
  ['ab-wheel', 'Ab Wheel Rollout', 'bodyweight', ['abs'], ['obliques', 'lower-back']],
]

const CORE: Exercise[] = ROWS.map(([id, name, equipment, primary, secondary = []]) => ({
  id,
  name,
  equipment,
  primary,
  secondary,
}))

/** The well-known gym staples (the hand-picked core list): what most people actually train with. */
export const STAPLE_IDS: ReadonlySet<string> = new Set(ROWS.map((r) => r[0]))

/** Core list first (its ids are in people's logs), then the wider library minus anything already named. */
export const DEFAULT_EXERCISES: Exercise[] = (() => {
  const ids = new Set(CORE.map((e) => e.id))
  const names = new Set(CORE.map((e) => e.name.toLowerCase()))
  const extra = libraryRows().filter((e) => {
    const fresh = !ids.has(e.id) && !names.has(e.name.toLowerCase())
    ids.add(e.id)
    names.add(e.name.toLowerCase())
    return fresh
  })
  return [...CORE, ...extra]
})()

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  other: 'Other',
}
