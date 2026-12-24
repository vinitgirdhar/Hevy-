import type { ShareWhat } from './screens/ShareCards'
import type { WorkoutRating } from './types'
import { create } from 'zustand'
import type { Metric } from './brain/stats'
import type { BadgeId } from './brain/game'
import type { MuscleId } from './types'

export type Route =
  | { kind: 'routine'; id: string }
  | { kind: 'routineEdit'; id?: string }
  | { kind: 'plan' }
  | { kind: 'exercises'; library?: boolean }
  | {
      kind: 'picker'
      onPick: (ids: string[]) => void
      /** sheet title (default "Add Exercises") */
      title?: string
      /** ranked picks shown above the library while not searching; one tap adds */
      suggest?: Array<{ id: string; reason: string }>
      /** pick exactly one: a tap adds it and closes */
      single?: boolean
    }
  | { kind: 'exercise'; id: string; pane?: 'sets' | 'chart' | 'muscles' | 'records' }
  | { kind: 'editSet'; exerciseId: string; sessionId?: string; setId?: string }
  | { kind: 'record'; exerciseId: string }
  | { kind: 'effort'; title: string; value?: 1 | 2 | 3 | 4 | 5; onPick: (n: 1 | 2 | 3 | 4 | 5) => void }
  | { kind: 'startSession' }
  | { kind: 'deleteAccount' }
  /** new exercise, or change an existing one when `id` is given */
  | { kind: 'exerciseNew'; id?: string }
  | { kind: 'session'; id: string }
  | { kind: 'sessionEdit'; id: string }
  | { kind: 'share'; what: ShareWhat }
  | { kind: 'muscle'; id: MuscleId; at: number }
  | { kind: 'metric'; metric: Metric }
  | { kind: 'settings' }
  | { kind: 'account' }
  | { kind: 'streak' }
  | { kind: 'trophies' }
  | { kind: 'badge'; id: BadgeId }
  /** shown once, right after a workout is saved */
  | { kind: 'victory'; id: string }
  | { kind: 'ai' }
  | { kind: 'planImport'; text: string }
  | { kind: 'planPaste' }
  | { kind: 'calendar'; onPick: (day: number) => void }
  | { kind: 'about' }
  | { kind: 'backdrops' }
  | { kind: 'form'; id: string }
  | { kind: 'export'; format?: 'csv' | 'json' }
  | { kind: 'importApps' }
  | { kind: 'reorderWorkout' }
  | { kind: 'finishWorkout'; dropped: number; onFinish: (rating?: WorkoutRating) => void }

/** push = page from the right, sheet = full card from the bottom, half = short bottom sheet */
export type Presentation = 'push' | 'sheet' | 'half'

export interface Screen {
  key: string
  route: Route
  mode: Presentation
  closing?: boolean
}

export type Tab = 'sets' | 'sessions' | 'body' | 'today'

interface Nav {
  tab: Tab
  stack: Screen[]
  workoutOpen: boolean
  setTab: (t: Tab) => void
  push: (route: Route, mode?: Presentation) => void
  /** Back: goes through browser history so Android's back button / desktop back stay in sync. */
  pop: () => void
  /** Close every open page/sheet at once (e.g. when a workout starts). */
  clearStack: (extra?: Partial<Pick<Nav, 'workoutOpen' | 'tab'>>) => void
  openWorkout: (open: boolean) => void
}

let n = 0
const ANIM_MS = 360
let ignorePop = false

export const useNav = create<Nav>()((set, get) => {
  const closeTop = () => {
    const top = [...get().stack].reverse().find((x) => !x.closing)
    if (!top) return
    set((s) => ({ stack: s.stack.map((x) => (x.key === top.key ? { ...x, closing: true } : x)) }))
    setTimeout(() => set((s) => ({ stack: s.stack.filter((x) => x.key !== top.key) })), ANIM_MS)
  }
  const liveCount = () => get().stack.filter((x) => !x.closing).length

  window.addEventListener('popstate', () => {
    if (ignorePop) {
      ignorePop = false
      return
    }
    if (liveCount()) closeTop()
  })

  return {
    tab: 'sets',
    stack: [],
    workoutOpen: false,
    setTab: (tab) => set({ tab }),
    push: (route, mode = 'push') => {
      set((s) => ({ stack: [...s.stack, { key: `s${++n}`, route, mode }] }))
      history.pushState({ hevy: n }, '')
    },
    pop: () => {
      if (history.state?.hevy && liveCount()) history.back()
      else closeTop()
    },
    clearStack: (extra = {}) => {
      const k = liveCount()
      set({ stack: [], ...extra })
      if (k && history.state?.hevy) {
        ignorePop = true
        history.go(-k)
      }
    },
    openWorkout: (workoutOpen) => set({ workoutOpen }),
  }
})
