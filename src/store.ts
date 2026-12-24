import { useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AppData, Exercise, Profile, Routine, Session, SetEntry, WorkoutRating } from './types'
import { editSessionSet, removeSessionSet, type SetPatch } from './lib/setOps'
import { DEFAULT_EXERCISES } from './data/exercises'
import { DEFAULT_PROFILE, demoSessions, starterRoutines } from './data/seed'
import { uid } from './lib/format'
import { bodyweightFor, restampBodyweight, stampBodyweight } from './brain/bodyweight'
import { linkSuperset, partnerIndex } from './lib/setChains'
import { plannedSets, suggestFor, routineSetCount } from './brain/progression'
import { safeStorage } from './lib/safeStorage'

/** Where the log lives on this device; batched writes, never overwrites a log it couldn't read. */
export const storage = safeStorage<Partial<AppData & { active?: Session }>>(() => {
  void import('./components/ui').then((m) => m.toast('Phone storage is full: free some space so new sets are saved'))
})

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object'
/** Drop anything damaged in a saved log (one bad record must never stop the whole log loading). */
function cleanSession(x: unknown): Session | null {
  if (!isObj(x) || typeof x.id !== 'string' || typeof x.startedAt !== 'number' || !Array.isArray(x.exercises)) return null
  const exercises = x.exercises
    .filter((e): e is Session['exercises'][number] => isObj(e) && typeof e.exerciseId === 'string' && Array.isArray(e.sets))
    .map((e) => ({ ...e, sets: e.sets.filter((st) => isObj(st) && typeof st.id === 'string') }))
  return { ...(x as unknown as Session), name: typeof x.name === 'string' ? x.name : 'Workout', exercises }
}

// ponytail: localStorage is the whole "backend" for now. Swap these actions for API calls later; UI only talks to the store.
interface Store extends AppData {
  active?: Session
  setProfile: (p: Partial<Profile>) => void
  saveRoutine: (r: Routine) => void
  deleteRoutine: (id: string) => void
  restoreRoutine: (r: Routine, index: number) => void
  moveRoutine: (id: string, dir: -1 | 1) => void
  /** move a routine from one position to another (drag to reorder) */
  reorderRoutine: (from: number, to: number) => void
  addRoutines: (rs: Routine[]) => void
  saveExercise: (e: Exercise) => void
  /** Change an exercise (name, type, muscles); its logged sets follow a change of type. */
  editExercise: (e: Exercise) => void
  deleteExercise: (id: string) => void
  /** Undo deleteExercise: the exercise returns, also to the workouts it was in. */
  restoreExercise: (e: Exercise, routines: Routine[]) => void
  startWorkout: (routineId?: string) => void
  updateActive: (fn: (s: Session) => Session) => void
  finishWorkout: (rating?: WorkoutRating) => Session | undefined
  discardWorkout: () => void
  deleteSession: (id: string) => void
  restoreSession: (s: Session) => void
  /** Save an edited past workout. */
  saveSession: (s: Session) => void
  /** Log one completed set right now (into the running workout, or today's Quick Log). Returns where it landed. */
  logSet: (exerciseId: string, weight: number, reps: number, effort?: SetEntry['effort']) => { sessionId: string; setId: string }
  updateSet: (sessionId: string, setId: string, patch: SetPatch, exerciseId?: string) => void
  deleteSet: (sessionId: string, setId: string) => void
  /** puts a backup in place; parts it doesn't have stay as they are */
  importData: (d: Partial<AppData>) => void
  /** Add workouts brought in from another app (and any exercises they need), oldest first. */
  importSessions: (sessions: Session[], exercises: Exercise[]) => void
  loadDemo: () => void
  resetAll: () => void
}

export const QUICK_LOG = 'Quick Log'

const initial = (): AppData => ({
  profile: DEFAULT_PROFILE,
  exercises: DEFAULT_EXERCISES,
  routines: [], // new accounts start from scratch
  sessions: [],
})

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initial(),
      active: undefined,

      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),

      saveRoutine: (r) =>
        set((s) => ({
          routines: s.routines.some((x) => x.id === r.id) ? s.routines.map((x) => (x.id === r.id ? r : x)) : [...s.routines, r],
        })),
      deleteRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
      restoreRoutine: (r, index) =>
        set((s) => (s.routines.some((x) => x.id === r.id) ? s : { routines: [...s.routines.slice(0, index), r, ...s.routines.slice(index)] })),
      moveRoutine: (id, dir) =>
        set((s) => {
          const i = s.routines.findIndex((r) => r.id === id)
          const j = i + dir
          if (i < 0 || j < 0 || j >= s.routines.length) return s
          const next = [...s.routines]
          ;[next[i], next[j]] = [next[j], next[i]]
          return { routines: next }
        }),
      reorderRoutine: (from, to) =>
        set((s) => {
          if (from === to || from < 0 || to < 0 || from >= s.routines.length || to >= s.routines.length) return s
          const next = [...s.routines]
          const [r] = next.splice(from, 1)
          next.splice(to, 0, r)
          return { routines: next }
        }),
      addRoutines: (rs) => set((s) => ({ routines: [...s.routines, ...rs] })),

      saveExercise: (e) =>
        set((s) => ({
          exercises: s.exercises.some((x) => x.id === e.id) ? s.exercises.map((x) => (x.id === e.id ? e : x)) : [...s.exercises, e],
        })),
      editExercise: (e) =>
        set((s) => {
          const before = s.exercises.find((x) => x.id === e.id)
          if (!before) return s
          const after: Exercise = e.custom ? e : { ...e, edited: true }
          const restamp = (x: Session) => restampBodyweight(x, before, after, s.profile.weightKg)
          return {
            exercises: s.exercises.map((x) => (x.id === e.id ? after : x)),
            sessions: s.sessions.map(restamp),
            active: s.active && restamp(s.active),
          }
        }),
      deleteExercise: (id) =>
        set((s) => ({
          exercises: s.exercises.filter((e) => e.id !== id),
          routines: s.routines.map((r) => ({ ...r, exercises: r.exercises.filter((x) => x.exerciseId !== id) })),
        })),

      restoreExercise: (e, before) =>
        set((s) => {
          if (s.exercises.some((x) => x.id === e.id)) return s
          const had = new Map(before.filter((r) => r.exercises.some((x) => x.exerciseId === e.id)).map((r) => [r.id, r]))
          return { exercises: [...s.exercises, e], routines: s.routines.map((r) => had.get(r.id) ?? r) }
        }),

      startWorkout: (routineId) => {
        if (get().active) return
        const r = get().routines.find((x) => x.id === routineId)
        const now = Date.now()
        const { sessions, exercises } = get()
        const active: Session = {
          id: uid(),
          name: r?.name ?? 'Workout',
          routineId: r?.id,
          startedAt: now,
          // prefilled with this workout's suggestion (double progression) once there's enough history
          exercises: (r?.exercises ?? []).map((re) => ({
            id: uid(),
            exerciseId: re.exerciseId,
            sets: plannedSets(
              suggestFor(
                sessions,
                exercises.find((e) => e.id === re.exerciseId),
                now,
              ),
              routineSetCount(sessions, r?.id, re.exerciseId, re.sets),
              re.reps,
            ).map((p) => ({ id: uid(), ...p, done: false })),
          })),
        }
        // supersets planned in the workout start paired
        const list = r?.exercises ?? []
        const ids = active.exercises.map((e) => e.id)
        set({
          active: list.reduce((a, re, i) => (re.supersetWith && partnerIndex(list, i) >= 0 ? linkSuperset(a, ids[i], re.supersetWith) : a), active),
        })
      },
      updateActive: (fn) => set((s) => (s.active ? { active: fn(s.active) } : s)),
      finishWorkout: (rating) => {
        const a = get().active
        if (!a) return undefined
        const { restEnd: _rest, ...rest } = a
        void _rest
        const cleaned: Session = {
          ...rest,
          endedAt: Date.now(),
          ...(rating ? { rating } : {}),
          exercises: a.exercises.map((e) => ({ ...e, sets: e.sets.filter((st) => st.done) })).filter((e) => e.sets.length),
        }
        const saved = stampBodyweight(cleaned, Object.fromEntries(get().exercises.map((e) => [e.id, e])), get().profile.weightKg)
        set((s) => ({ active: undefined, sessions: saved.exercises.length ? [...s.sessions, saved] : s.sessions }))
        return saved.exercises.length ? saved : undefined
      },
      discardWorkout: () => set({ active: undefined }),
      deleteSession: (id) => set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) })),
      restoreSession: (x) => set((s) => (s.sessions.some((y) => y.id === x.id) ? s : { sessions: [...s.sessions, x] })),
      saveSession: (x) =>
        set((s) => {
          const saved = stampBodyweight(x, Object.fromEntries(s.exercises.map((e) => [e.id, e])), s.profile.weightKg)
          return { sessions: s.sessions.map((y) => (y.id === x.id ? saved : y)).sort((a, b) => a.startedAt - b.startedAt) }
        }),
      importSessions: (incoming, newExercises) =>
        set((s) => {
          const exercises = [...s.exercises, ...newExercises.filter((e) => !s.exercises.some((x) => x.id === e.id))]
          const byId = Object.fromEntries(exercises.map((e) => [e.id, e]))
          const added = incoming.map((x) => stampBodyweight(x, byId, s.profile.weightKg))
          return { exercises, sessions: [...s.sessions, ...added].sort((a, b) => a.startedAt - b.startedAt) }
        }),

      logSet: (exerciseId, weight, reps, effort) => {
        const now = Date.now()
        const ex = get().exercises.find((e) => e.id === exerciseId)
        const bw = bodyweightFor(ex, get().profile.weightKg)
        const entry: SetEntry = { id: uid(), weight, reps, done: true, completedAt: now, ...(effort ? { effort } : {}), ...(bw ? { bw } : {}) }
        const add = (sess: Session): Session => {
          const has = sess.exercises.some((e) => e.exerciseId === exerciseId)
          return {
            ...sess,
            exercises: has
              ? sess.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, sets: [...e.sets, entry] } : e))
              : [...sess.exercises, { id: uid(), exerciseId, sets: [entry] }],
          }
        }
        const { active, sessions } = get()
        if (active) {
          set({ active: add(active) })
          return { sessionId: active.id, setId: entry.id }
        }
        const dayStart = new Date(now).setHours(0, 0, 0, 0)
        const quick = sessions.find((x) => x.name === QUICK_LOG && x.startedAt >= dayStart)
        if (quick) {
          set({ sessions: sessions.map((x) => (x.id === quick.id ? { ...add(x), endedAt: now } : x)) })
          return { sessionId: quick.id, setId: entry.id }
        }
        const fresh = add({ id: uid(), name: QUICK_LOG, startedAt: now, endedAt: now, exercises: [] })
        set({ sessions: [...sessions, fresh] })
        return { sessionId: fresh.id, setId: entry.id }
      },
      updateSet: (sessionId, setId, patch, exerciseId) =>
        set((s) =>
          s.active?.id === sessionId
            ? { active: editSessionSet(s.active, setId, patch, exerciseId, false) }
            : {
                sessions: s.sessions.map((x) => (x.id === sessionId ? editSessionSet(x, setId, patch, exerciseId, true) : x)).filter((x) => x.exercises.length),
              },
        ),
      deleteSet: (sessionId, setId) =>
        set((s) =>
          s.active?.id === sessionId
            ? { active: removeSessionSet(s.active, setId, false) }
            : { sessions: s.sessions.map((x) => (x.id === sessionId ? removeSessionSet(x, setId, true) : x)).filter((x) => x.exercises.length) },
        ),

      importData: (d) =>
        set((s) => {
          const have = new Set(d.exercises?.map((e) => e.id))
          return {
            profile: d.profile ? { ...DEFAULT_PROFILE, ...d.profile } : s.profile,
            exercises: [...(d.exercises ?? []), ...s.exercises.filter((e) => !have.has(e.id))],
            routines: d.routines ?? s.routines,
            sessions: d.sessions ?? s.sessions,
          }
        }),
      loadDemo: () => {
        const s = get()
        const byId = Object.fromEntries(s.exercises.map((e) => [e.id, e]))
        // developer helper (screenshots): add sample workouts too if the account has none
        const routines = s.routines.length ? s.routines : starterRoutines()
        set({ routines, sessions: [...s.sessions, ...demoSessions(routines, byId, Date.now())] })
      },
      resetAll: () => set({ ...initial(), active: undefined }),
    }),
    {
      name: 'viva-heavy',
      version: 1,
      storage,
      // could not load the saved log: never write over it this run (it stays on the phone untouched)
      onRehydrateStorage: () => (_state, error) => error && storage.block(),
      // new library exercises reach existing installs; your own and edited ones (e.g. failure mode) are kept
      merge: (saved, current) => {
        const s = { ...((saved ?? {}) as Partial<typeof current>) }
        if (s.sessions) s.sessions = (Array.isArray(s.sessions) ? s.sessions : []).map(cleanSession).filter((x): x is Session => !!x)
        if (s.active) s.active = cleanSession(s.active) ?? undefined
        if (s.exercises && !Array.isArray(s.exercises)) delete s.exercises
        if (s.routines && !Array.isArray(s.routines)) delete s.routines
        const mine = (s.exercises ?? []).filter((e) => isObj(e) && typeof e.id === 'string')
        const have = new Set(mine.map((e) => e.id))
        const exercises = s.exercises ? [...mine, ...DEFAULT_EXERCISES.filter((e) => !have.has(e.id))] : current.exercises
        // bodyweight sets logged before body weight counted toward load get it now (no-op once stamped)
        const byId = Object.fromEntries(exercises.map((e) => [e.id, e]))
        const sessions = s.sessions?.map((x) => stampBodyweight(x, byId, s.profile?.weightKg))
        return { ...current, ...s, exercises, ...(sessions ? { sessions } : {}) }
      },
    }, // storage key kept so existing logs survive the rename,
  ),
)

export function useExerciseMap(): Record<string, Exercise> {
  const exercises = useStore((s) => s.exercises)
  return useMemo(() => Object.fromEntries(exercises.map((e) => [e.id, e])), [exercises])
}

/** Validates an imported backup before it replaces local data. Backups can hold just some of the parts. */
export function parseBackup(text: string): Partial<AppData> {
  let d: unknown
  try {
    d = JSON.parse(text)
  } catch {
    throw new Error('Not a backup file')
  }
  if (!isObj(d)) throw new Error('Not a backup file')
  const { exercises, routines, sessions, profile } = d as Partial<AppData>
  const lists = [exercises, routines, sessions]
  if (lists.every((x) => !x) && !profile) throw new Error('Not a backup file')
  if (lists.some((x) => x && !Array.isArray(x)) || (profile && !isObj(profile))) throw new Error('This backup is damaged')
  return { ...(exercises && { exercises }), ...(routines && { routines }), ...(sessions && { sessions }), ...(profile && { profile }) }
}
