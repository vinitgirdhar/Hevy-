export type MuscleId =
  | 'chest'
  | 'deltoids'
  | 'triceps'
  | 'upper-back'
  | 'trapezius'
  | 'biceps'
  | 'forearm'
  | 'lower-back'
  | 'quadriceps'
  | 'hamstring'
  | 'gluteal'
  | 'adductors'
  | 'calves'
  | 'abs'
  | 'obliques'

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell' | 'other'

export interface Exercise {
  id: string
  name: string
  primary: MuscleId[]
  secondary: MuscleId[]
  equipment: Equipment
  custom?: boolean
  /** Logged as "to failure": sets record a 1–5 effort level instead of counted reps */
  toFailure?: boolean
  /** bodyweight type: fraction of body weight a rep lifts, when set by hand (else guessed from the name) */
  bwShare?: number
  /** a built-in exercise you changed: kept in backups like your own ones */
  edited?: boolean
}

export interface SetEntry {
  id: string
  weight: number
  reps: number
  done: boolean
  completedAt?: number
  warmup?: boolean
  /** Set label beyond warm-up */
  tag?: 'drop' | 'failure'
  note?: string
  /** 1–5 closeness to failure (5 = failure), used when reps aren't counted */
  effort?: 1 | 2 | 3 | 4 | 5
  /** bodyweight exercises: kg of body weight this set moved, on top of `weight` (frozen when logged) */
  bw?: number
  /** superset: id of the set (in another exercise) this one was done straight after */
  pairedWith?: string
}

export interface SessionExercise {
  id: string
  exerciseId: string
  sets: SetEntry[]
  /** exercise last supersetted with this one (one tap repeats it) */
  supersetWith?: string
  /** only here as a superset partner of that session exercise: no card of its own */
  supersetOf?: string
}

export interface Session {
  id: string
  name: string
  routineId?: string
  startedAt: number
  endedAt?: number
  exercises: SessionExercise[]
  /** running rest timer end (active workout only) */
  restEnd?: number
  /** how the workout felt, rated when finishing: 1 Easy … 5 All-out, 6 Gandfaad */
  rating?: WorkoutRating
}

export type WorkoutRating = 1 | 2 | 3 | 4 | 5 | 6

export interface RoutineExercise {
  exerciseId: string
  sets: number
  reps: number
  /** superset: exerciseId in this workout done straight after each set of this one */
  supersetWith?: string
}

export type RoutineColor = 'yellow' | 'green' | 'red' | 'blue' | 'purple' | 'orange' | 'pink' | 'teal' | 'indigo' | 'lime'

export type RoutineIconName =
  | 'dumbbell'
  | 'barbell'
  | 'kettlebell'
  | 'plate'
  | 'biceps'
  | 'fist'
  | 'flame'
  | 'zap'
  | 'skull'
  | 'trending'
  | 'trophy'
  | 'timer'
  | 'heart'
  | 'footprints'
  | 'bike'
  | 'beef'

/** icon names older versions saved; shown with the closest gym icon */
export type LegacyRoutineIcon = 'book' | 'mountain' | 'target' | 'rocket' | 'activity' | 'star' | 'crown' | 'swords' | 'shield' | 'sun' | 'moon' | 'leaf'

export interface Routine {
  id: string
  name: string
  color: RoutineColor
  icon?: RoutineIconName | LegacyRoutineIcon
  exercises: RoutineExercise[]
}

export type Theme = 'dark' | 'light' | 'system'
export type Accent = 'yellow' | 'red' | 'orange' | 'pink' | 'violet' | 'blue' | 'cyan'

export type Finish = 'vivid' | 'matte'

export interface Profile {
  name: string
  avatar?: string
  weeklyGoal: number
  theme: Theme
  accent: Accent
  restSeconds: number
  /** display units (data is always kg / cm) */
  weightUnit?: 'kg' | 'lb'
  heightUnit?: 'cm' | 'ft'
  /** colour finish: vivid neon (default) or soft matte */
  finish?: Finish
  /** gradient wallpaper id from BACKDROPS (theme.ts); unset = plain */
  backdrop?: string
  /** restores this account's cloud backup on another phone (only its hash leaves the device) */
  recoveryCode?: string
  /** workout standby after this many idle seconds; 0 = off (default 15) */
  idleSeconds?: number
  bodyModel: 'male' | 'female'
  /** set by onboarding */
  /** any accent colour picked on the hue bar; overrides the `accent` preset */
  accentHex?: string
  onboarded?: boolean
  age?: number
  heightCm?: number
  weightKg?: number
  goal?: 'muscle' | 'strength' | 'general'
  experience?: 'beginner' | 'intermediate' | 'advanced'
}

export interface AppData {
  profile: Profile
  exercises: Exercise[]
  routines: Routine[]
  sessions: Session[]
}
