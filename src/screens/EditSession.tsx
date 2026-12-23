import { useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, toast } from '../components/ui'
import { ask } from '../components/Confirm'
import { EffortBadge } from '../components/EffortDial'
import { KIND_OF, num, SetKindMenu, WeightCell } from '../components/SetCells'
import { bodyweightShare } from '../brain/bodyweight'
import { fromInputs, toDateInput, toTimeInput } from '../lib/dateInput'
import { uid } from '../lib/format'
import { haptic, tick } from '../lib/haptics'
import { removeExercise, removeSet } from '../lib/setChains'
import { retime } from '../lib/setOps'
import { weightUnit } from '../lib/units'
import type { Session, SessionExercise, SetEntry } from '../types'

const MIN = 60_000
const minutesOf = (s: Session) => String(Math.round(((s.endedAt ?? s.startedAt) - s.startedAt) / MIN))
const logged = (x: SetEntry) => x.reps > 0 || !!x.effort

/** Fix a workout you already logged: name, day, time, length, and every set and exercise in it. */
export function EditSession({ id }: { id: string }) {
  const [original] = useState(() => useStore.getState().sessions.find((x) => x.id === id))
  if (!original) return <NavHeader title="Edit Workout" />
  return <Editor original={original} />
}

function Editor({ original }: { original: Session }) {
  const exMap = useExerciseMap()
  const { push, pop } = useNav.getState() // actions only: never re-render on navigation
  const [draft, setDraft] = useState(original)
  const [date, setDate] = useState(() => toDateInput(original.startedAt))
  const [time, setTime] = useState(() => toTimeInput(original.startedAt))
  const [minutes, setMinutes] = useState(() => minutesOf(original))
  const [menu, setMenu] = useState<{ exId: string; set: SetEntry; num: number; x: number; y: number } | null>(null)

  const patchSet = (exId: string, setId: string, patch: Partial<SetEntry>) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((e) => (e.id === exId ? { ...e, sets: e.sets.map((x) => (x.id === setId ? { ...x, ...patch } : x)) } : e)),
    }))

  // a new set sits at the time of the set above it, so rest times stay as they were
  const newSet = (from?: SetEntry): SetEntry => ({
    id: uid(),
    weight: from?.weight ?? 0,
    reps: from?.reps ?? 0,
    effort: from?.effort,
    done: true,
    completedAt: from?.completedAt ?? draft.endedAt ?? draft.startedAt,
  })
  const addSet = (ex: SessionExercise) => {
    haptic()
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === ex.id ? { ...e, sets: [...e.sets, newSet(e.sets.at(-1))] } : e)) }))
  }
  const addExercises = () =>
    push(
      {
        kind: 'picker',
        onPick: (ids) => setDraft((d) => ({ ...d, exercises: [...d.exercises, ...ids.map((exerciseId) => ({ id: uid(), exerciseId, sets: [newSet()] }))] })),
      },
      'sheet',
    )
  const dropExercise = async (ex: SessionExercise) => {
    if (await ask(`Remove ${exMap[ex.exerciseId]?.name ?? 'exercise'}?`, { ok: 'Remove', destructive: true })) setDraft((d) => removeExercise(d, ex.id))
  }

  const save = () => {
    const exercises = draft.exercises.filter((e) => e.sets.length)
    if (!exercises.length) return toast('Keep at least one set, or delete the workout')
    // sets that were saved without reps (a timed hold, say) may stay that way; new and changed ones need them
    const was = new Map(original.exercises.flatMap((e) => e.sets.map((x) => [x.id, x])))
    const blank = exercises.find((e) => e.sets.some((x) => !logged(x) && (!was.has(x.id) || logged(was.get(x.id)!))))
    if (blank) return toast(`Enter reps for ${exMap[blank.exerciseId]?.name ?? 'every set'}`)

    // untouched fields keep the exact original times
    const moved = date !== toDateInput(original.startedAt) || time !== toTimeInput(original.startedAt)
    if (moved && (!date || !time)) return toast('Pick a date and time')
    const start = moved ? fromInputs(date, time, new Date(original.startedAt).getSeconds()) : original.startedAt
    const mins = minutes === minutesOf(original) ? undefined : Math.min(24 * 60, Math.round(num(minutes)))
    if (start > Date.now()) return toast('That time is in the future')

    useStore.getState().saveSession(retime({ ...draft, name: draft.name.trim() || original.name, exercises }, start, mins))
    haptic()
    toast('Workout updated')
    pop()
  }

  return (
    <>
      <div className="scroll edit-session">
        <NavHeader
          title="Edit Workout"
          right={
            <button className="gbtn accent" onClick={save}>
              Save
            </button>
          }
        />
        <input
          className="field"
          value={draft.name}
          maxLength={60}
          aria-label="Workout name"
          placeholder={original.name}
          enterKeyHint="done"
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <div className="group es-when">
          <div className="es-row">
            <span>Started</span>
            <span className="hstack" style={{ gap: 8 }}>
              <input className="es-pill" type="date" value={date} max={toDateInput(Date.now())} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
              <input className="es-pill" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Start time" />
            </span>
          </div>
          <label className="es-row">
            <span>Duration</span>
            <span className="hstack" style={{ gap: 8 }}>
              <input
                className="es-pill es-min num"
                inputMode="numeric"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 4))}
                aria-label="Duration in minutes"
              />
              <span className="muted">min</span>
            </span>
          </label>
        </div>

        <div className="stack" style={{ marginTop: 18 }}>
          {draft.exercises.map((ex) => {
            const e = exMap[ex.exerciseId]
            const bw = bodyweightShare(e) > 0
            let working = 0
            return (
              <div key={ex.id} className="card es-ex">
                <div className="es-ex-head">
                  <b className="ellipsis">{e?.name ?? 'Exercise'}</b>
                  <button className="ex-more" aria-label={`Remove ${e?.name ?? 'exercise'}`} onClick={() => dropExercise(ex)}>
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="set-grid edit head">
                  <span style={{ textAlign: 'center' }}>Set</span>
                  <span style={{ textAlign: 'center' }}>{bw ? `+${weightUnit()}` : weightUnit()}</span>
                  <span style={{ textAlign: 'center' }}>{e?.toFailure ? 'Effort' : 'Reps'}</span>
                  <span />
                </div>
                {ex.sets.map((set) => {
                  const kind = KIND_OF(set)
                  if (kind === 'working' || kind === 'failure') working++
                  const n = kind === 'working' || kind === 'failure' ? working : working + 1
                  return (
                    <div key={set.id} className="set-grid edit set-row">
                      <button
                        className={`set-num ${kind}`}
                        aria-label={`Set type: ${kind}. Tap to change`}
                        onClick={(ev) => {
                          tick()
                          const r = ev.currentTarget.getBoundingClientRect()
                          setMenu({ exId: ex.id, set, num: n, x: r.left, y: r.bottom + 6 })
                        }}
                      >
                        {kind === 'warmup' ? 'W' : kind === 'failure' ? 'F' : kind === 'drop' ? 'D' : n}
                      </button>
                      <WeightCell kg={set.weight} bw={bw} onChange={(kg) => patchSet(ex.id, set.id, { weight: kg })} />
                      {e?.toFailure && !set.reps ? (
                        <button
                          className="cell effort-cell"
                          aria-label="How close to failure"
                          onClick={() =>
                            push({ kind: 'effort', title: e.name, value: set.effort, onPick: (effort) => patchSet(ex.id, set.id, { effort }) }, 'half')
                          }
                        >
                          <EffortBadge value={set.effort} />
                        </button>
                      ) : (
                        <input
                          className="cell"
                          inputMode="numeric"
                          placeholder="0"
                          value={set.reps || ''}
                          onChange={(ev) => patchSet(ex.id, set.id, { reps: Math.round(num(ev.target.value)) })}
                          aria-label="Reps"
                        />
                      )}
                      <button className="es-del" aria-label="Delete set" onClick={() => (haptic(), setDraft((d) => removeSet(d, ex.id, set.id)))}>
                        <Minus size={16} strokeWidth={2.8} />
                      </button>
                    </div>
                  )
                })}
                <button className="btn secondary es-add" onClick={() => addSet(ex)}>
                  <Plus size={18} /> Add Set
                </button>
              </div>
            )
          })}
          <button className="btn secondary" onClick={addExercises}>
            <Plus size={20} /> Add Exercise
          </button>
        </div>
      </div>
      {/* outside the scroller: its content is drawn at 90%, which would shift a fixed menu */}
      {menu && (
        <SetKindMenu
          x={menu.x}
          y={menu.y}
          current={KIND_OF(menu.set)}
          num={menu.num}
          onPick={(patch) => patchSet(menu.exId, menu.set.id, patch)}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  )
}
