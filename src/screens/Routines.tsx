import { useShallow } from 'zustand/react/shallow'
import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Ellipsis,
  Link2,
  Play,
  Plus,
  Search,
  Share,
  SquarePen,
  Trash2,
  X,
} from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, ROUTINE_COLORS, Row, Stepper, toast } from '../components/ui'
import { MUSCLES } from '../brain/muscles'
import { askWorkoutNotifications } from '../lib/liveWorkout'
import { calibration } from '../brain/recovery'
import { useMuscles } from './BodyTab'
import { MiniBody, freshColor } from '../components/BodyMap'
import { ROUTINE_ICONS, RoutineIcon, gymIcon } from '../components/RoutineIcon'
import { IconRing } from '../components/IconRing'
import { SwipeRow } from '../components/SwipeRow'
import { HoldReorder } from '../components/HoldReorder'
import { loggedSets } from '../brain/history'
import { TILE } from '../theme'
import { GlassButton, GlassDiv } from '../components/GlassDiv'
import type { MuscleId } from '../types'
import { linkable, partnerIndex } from '../lib/setChains'
import { plural, uid } from '../lib/format'
import { haptic } from '../lib/haptics'
import type { Routine, RoutineColor } from '../types'
import { ask } from '../components/Confirm'

export async function startRoutine(routineId?: string): Promise<void> {
  const { active, startWorkout } = useStore.getState()
  if (active && !(await ask('A workout is already in progress. Resume it?', { ok: 'Resume workout' }))) return
  startWorkout(routineId)
  haptic()
  askWorkoutNotifications() // one-time permission so it can show "Workout in progress" when you leave the app
  useNav.getState().clearStack({ workoutOpen: true })
}

export function RoutineScreen({ id }: { id: string }) {
  const routine = useStore((s) => s.routines.find((r) => r.id === id))
  const sessions = useStore((s) => s.sessions)
  const exMap = useExerciseMap()
  const { push, pop } = useNav.getState() // actions only: never re-render on navigation
  const [menu, setMenu] = useState(false)
  const statuses = useMuscles(Math.ceil(Date.now() / 60000) * 60000)
  const cal = calibration(sessions)
  const calibrated = cal.calibrated
  if (!routine) return <NavHeader title="Workout" />
  const targets = [...new Set(routine.exercises.flatMap((e) => exMap[e.exerciseId]?.primary ?? []))] as MuscleId[]
  const lastDone = (exerciseId: string) => {
    const l = loggedSets(sessions, exerciseId).pop()
    return l ? new Date(l.t).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }) : undefined
  }

  const removeAt = (i: number) => {
    const before = routine
    useStore.getState().saveRoutine({ ...routine, exercises: routine.exercises.filter((_, j) => j !== i) })
    toast(`Removed ${exMap[routine.exercises[i].exerciseId]?.name ?? 'exercise'}`, { label: 'Undo', onClick: () => useStore.getState().saveRoutine(before) })
  }
  const addExercises = () =>
    push(
      {
        kind: 'picker',
        onPick: (ids) => {
          const cur = useStore.getState().routines.find((r) => r.id === id)
          if (cur) useStore.getState().saveRoutine({ ...cur, exercises: [...cur.exercises, ...ids.map((exerciseId) => ({ exerciseId, sets: 3, reps: 10 }))] })
        },
      },
      'sheet',
    )
  const duplicate = () => {
    const names = new Set(useStore.getState().routines.map((r) => r.name))
    let n = 2
    while (names.has(`${routine.name} ${n}`)) n++
    useStore.getState().addRoutines([{ ...routine, id: uid(), name: `${routine.name} ${n}` }])
    haptic()
    toast('Workout duplicated')
  }
  const share = () => push({ kind: 'share', what: { type: 'routine', id: routine.id } }, 'sheet')

  return (
    <>
      <div className="scroll routine-page">
        <div className="topbar">
          <button className="gbtn icon glass" aria-label="Back" onClick={pop}>
            <ChevronLeft size={26} />
          </button>
          <h1 className="ellipsis">{routine.name}</h1>
          <div className="glass hstack" style={{ borderRadius: 999, height: 48, gap: 0, padding: '0 4px', position: 'relative' }}>
            <button className="gbtn icon" aria-label="Share workout" onClick={share}>
              <Share size={20} />
            </button>
            <button className="gbtn icon" aria-label="More" onClick={() => setMenu(!menu)}>
              <Ellipsis size={22} />
            </button>
            {menu && (
              <div className="popover glass" onClick={() => setMenu(false)}>
                <button onClick={() => push({ kind: 'routineEdit', id }, 'sheet')}>
                  <SquarePen size={18} /> Edit sets and reps
                </button>
                <button onClick={duplicate}>
                  <CopyPlus size={18} /> Duplicate
                </button>
                <button
                  className="danger"
                  onClick={async () => {
                    if (!(await ask(`Delete "${routine.name}"? Past sessions are kept.`, { ok: 'Delete', destructive: true }))) return
                    useStore.getState().deleteRoutine(id)
                    pop()
                  }}
                >
                  <Trash2 size={18} /> Delete workout
                </button>
              </div>
            )}
          </div>
        </div>

        {targets.length > 0 && (
          <div className="card readiness">
            <div className="readiness-head">
              <span>Muscle readiness</span>
              <span className="tiny">{calibrated ? 'recovered' : `calibrating · ${cal.done}/${cal.needed} workouts`}</span>
            </div>
            <div className="readiness-grid">
              {targets.map((m) => {
                const st = statuses.find((x) => x.id === m)
                const pct = calibrated ? (st?.pct ?? 100) : 0
                const color = !calibrated ? 'var(--text-3)' : !st || st.state === 'fresh' ? 'var(--good)' : freshColor(pct)
                return (
                  <button key={m} className="ready-cell" onClick={() => push({ kind: 'muscle', id: m, at: Date.now() }, 'sheet')}>
                    <span className="ready-top">
                      <span className="ellipsis">{MUSCLES[m].name}</span>
                      <b className="num" style={{ color }}>
                        {calibrated ? `${pct}%` : '—'}
                      </b>
                    </span>
                    <span className="ready-bar">
                      <i style={{ width: `${pct}%`, background: color }} />
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {routine.exercises.length ? (
          // hold a row to pick it up and drag it into place
          <HoldReorder
            className="group ex-list"
            items={routine.exercises}
            keyOf={(re, i) => `${re.exerciseId}-${i}`}
            onMove={(from, to) => {
              const list = [...routine.exercises]
              const [moved] = list.splice(from, 1)
              list.splice(to, 0, moved)
              useStore.getState().saveRoutine({ ...routine, exercises: list })
            }}
            render={(re, i) => {
              const ex = exMap[re.exerciseId]
              const st = statuses.find((x) => x.id === ex?.primary[0])
              const done = lastDone(re.exerciseId)
              const partner = partnerIndex(routine.exercises, i)
              return (
                <SwipeRow
                  start={{ label: 'Record', icon: <Plus />, color: TILE.green, onTrigger: () => push({ kind: 'record', exerciseId: re.exerciseId }, 'half') }}
                  end={{ label: 'Remove', icon: <Trash2 />, color: TILE.red, destructive: true, onTrigger: () => removeAt(i) }}
                >
                  <button className="ex-row" onClick={() => ex && push({ kind: 'exercise', id: ex.id })}>
                    {st ? <MiniBody status={st} mode="freshness" /> : <span className="mini-body" />}
                    <span className="label">
                      <b>{ex?.name ?? 'Unknown exercise'}</b>
                      <small className="num">{done ? `${done} · ${re.sets} × ${re.reps}` : `${re.sets} × ${re.reps} · not done yet`}</small>
                      {partner >= 0 && (
                        <small className="ss-note ellipsis">
                          <Link2 size={12} /> Superset with {exMap[re.supersetWith!]?.name ?? 'exercise'}
                        </small>
                      )}
                    </span>
                    <ChevronRight size={20} className="chev" />
                  </button>
                </SwipeRow>
              )
            }}
          />
        ) : (
          <div className="empty">
            <h3>No exercises</h3>
            <div>Search below to add some.</div>
          </div>
        )}
      </div>
      <div className="dock">
        <div className="dock-row">
          <button className="gbtn icon glass" aria-label="Edit sets and reps" onClick={() => push({ kind: 'routineEdit', id }, 'sheet')}>
            <SquarePen size={21} />
          </button>
          <GlassButton className="dock-search glass" onClick={addExercises}>
            <Search size={18} />
            <span className="ellipsis">Search or add exercises</span>
          </GlassButton>
          <button className="gbtn icon glass" aria-label="Duplicate workout" onClick={duplicate}>
            <CopyPlus size={21} />
          </button>
        </div>
        <GlassDiv className="dock-bar glass">
          <div className="dock-meta">
            <b>{plural(routine.exercises.length, 'exercise')}</b>
            <span className="num">
              {routine.exercises.reduce((a, e) => a + e.sets, 0)} sets · ~{Math.max(10, Math.round(routine.exercises.reduce((a, e) => a + e.sets, 0) * 2.5))}{' '}
              min
            </span>
          </div>
          <button className="dock-start" onClick={() => startRoutine(id)}>
            <Play size={17} /> Start
          </button>
        </GlassDiv>
      </div>
    </>
  )
}

const COLORS = Object.keys(ROUTINE_COLORS) as RoutineColor[]

export function RoutineEditor({ id }: { id?: string }) {
  const existing = useStore((s) => s.routines.find((r) => r.id === id))
  const { saveRoutine, deleteRoutine } = useStore(useShallow((s) => ({ saveRoutine: s.saveRoutine, deleteRoutine: s.deleteRoutine })))
  const exMap = useExerciseMap()
  const { push, pop } = useNav.getState() // actions only: never re-render on navigation
  const [draft, setDraft] = useState<Routine>(() => existing ?? { id: uid(), name: '', color: 'yellow', icon: 'dumbbell', exercises: [] })
  const color = ROUTINE_COLORS[draft.color]
  // icon dial: open for a new workout, folds away while you type the name and after you pick
  const [ringOpen, setRingOpen] = useState(!existing)
  const [iconPicked, setIconPicked] = useState(!!existing)
  const foldTimer = useRef<number>(undefined)
  const pickIcon = (icon: Routine['icon']) => {
    setDraft((d) => ({ ...d, icon }))
    setIconPicked(true)
    clearTimeout(foldTimer.current)
    foldTimer.current = window.setTimeout(() => setRingOpen(false), 900) // let the choice land before folding away
  }

  const update = (i: number, patch: Partial<Routine['exercises'][number]>) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) }))
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = i + dir
      if (j < 0 || j >= d.exercises.length) return d
      const next = [...d.exercises]
      ;[next[i], next[j]] = [next[j], next[i]]
      return { ...d, exercises: next }
    })
  const addExercises = () =>
    push(
      {
        kind: 'picker',
        onPick: (ids) => setDraft((d) => ({ ...d, exercises: [...d.exercises, ...ids.map((exerciseId) => ({ exerciseId, sets: 3, reps: 10 }))] })),
      },
      'sheet',
    )

  const save = () => {
    if (!draft.name.trim()) return toast('Give the workout a name')
    saveRoutine({ ...draft, name: draft.name.trim() })
    haptic()
    pop()
  }

  const totalSets = draft.exercises.reduce((n, e) => n + e.sets, 0)

  return (
    <div className="scroll editor">
      <NavHeader
        title={existing ? 'Edit Workout' : 'New Workout'}
        right={
          <button className="gbtn accent" onClick={save}>
            Save
          </button>
        }
      />

      <div className="card editor-hero">
        <RoutineIcon routine={draft} size={30} tile />
        <div style={{ flex: 1, minWidth: 0 }}>
          <input
            className="editor-name"
            placeholder="Workout name"
            value={draft.name}
            maxLength={40}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            onFocus={() => setRingOpen(false)}
            onBlur={() => !iconPicked && setRingOpen(true)}
            enterKeyHint="done"
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <div className="tiny num">
            {plural(draft.exercises.length, 'exercise')} · {plural(totalSets, 'set')} · ~{Math.max(5, Math.round(totalSets * 2.5))} min
          </div>
        </div>
      </div>

      <div className="section-title">Icon</div>
      <div className={`card icon-ring-card ${ringOpen ? 'open' : 'closed'}`}>
        <div className="fold fold-compact">
          <div>
            <button className="ir-compact" aria-expanded={ringOpen} onClick={() => (clearTimeout(foldTimer.current), setRingOpen(true))}>
              <RoutineIcon routine={draft} size={22} tile />
              <b>{ROUTINE_ICONS[gymIcon(draft.icon)][1]}</b>
              <span className="tiny">Change</span>
              <ChevronDown size={18} />
            </button>
          </div>
        </div>
        <div className="fold fold-ring">
          <div>
            <IconRing value={gymIcon(draft.icon)} color={color} onChange={pickIcon} onGrab={() => clearTimeout(foldTimer.current)} />
          </div>
        </div>
      </div>

      <div className="section-title">Colour</div>
      <div className="card color-row">
        {COLORS.map((c) => (
          <button
            key={c}
            aria-label={c}
            className={`color-dot ${draft.color === c ? 'on' : ''}`}
            style={{ background: ROUTINE_COLORS[c], ['--ring' as string]: ROUTINE_COLORS[c] }}
            onClick={() => (haptic(), setDraft({ ...draft, color: c }))}
          />
        ))}
      </div>

      <div className="section-title">
        <span>Exercises</span>
        <span className="tiny num">{draft.exercises.length}</span>
      </div>
      <div className="group">
        {draft.exercises.map((re, i) => {
          const ex = exMap[re.exerciseId]
          return (
            <div key={`${re.exerciseId}-${i}`} className="ed-ex">
              <div className="ed-top">
                <span className="ed-num num" style={{ color }}>
                  {i + 1}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>
                    {ex?.name ?? re.exerciseId}
                  </b>
                  <span className="tiny">{ex?.primary.map((m) => MUSCLES[m].name).join(', ')}</span>
                </div>
                <button aria-label="Move up" className="ed-icon" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp size={17} />
                </button>
                <button aria-label="Move down" className="ed-icon" disabled={i === draft.exercises.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown size={17} />
                </button>
                <button
                  aria-label="Remove exercise"
                  className="ed-icon danger"
                  onClick={() => setDraft((d) => ({ ...d, exercises: d.exercises.filter((_, j) => j !== i) }))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="ed-steps">
                <span className="tiny">Sets</span>
                <Stepper value={re.sets} min={1} max={10} onChange={(v) => update(i, { sets: v })} />
                <span className="tiny">Reps</span>
                <Stepper value={re.reps} min={1} max={30} onChange={(v) => update(i, { reps: v })} />
              </div>
              {partnerIndex(draft.exercises, i) >= 0 ? (
                <button className="ed-link on" onClick={() => (haptic(), update(i, { supersetWith: undefined }))}>
                  <Link2 size={15} />
                  <span className="ellipsis">Superset with {exMap[re.supersetWith!]?.name ?? 'exercise'}</span>
                  <X size={15} />
                </button>
              ) : (
                linkable(draft.exercises, i) && (
                  <button className="ed-link" onClick={() => (haptic(), update(i, { supersetWith: draft.exercises[i + 1].exerciseId }))}>
                    <Link2 size={15} />
                    <span className="ellipsis">Superset with {exMap[draft.exercises[i + 1].exerciseId]?.name ?? 'next'}</span>
                  </button>
                )
              )}
            </div>
          )
        })}
        <Row tone="accent" icon={<Plus size={22} />} label="Add exercises" onClick={addExercises} />
      </div>

      {existing && (
        <button
          className="ed-delete"
          onClick={async () => {
            if (!(await ask(`Delete "${existing.name}"? Past sessions are kept.`, { ok: 'Delete', destructive: true }))) return
            deleteRoutine(existing.id)
            useNav.getState().clearStack()
          }}
        >
          Delete workout
        </button>
      )}
    </div>
  )
}
