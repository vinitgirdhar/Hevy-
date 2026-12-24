import { GripVertical } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { HoldReorder } from '../components/HoldReorder'
import { ExerciseThumb } from '../components/BodyMap'
import type { SessionExercise } from '../types'

/**
 * Rearrange the running workout: a compact list of its exercises to hold and drag. Superset partners that
 * live under another exercise's card move with it.
 */
export function ReorderWorkout() {
  const active = useStore((s) => s.active)
  const updateActive = useStore((s) => s.updateActive)
  const exMap = useExerciseMap()
  const { pop } = useNav.getState() // actions only: never re-render on navigation
  if (!active) return null
  const cards = active.exercises.filter((e) => !e.supersetOf || e.sets.some((x) => !x.pairedWith))

  const move = (from: number, to: number) =>
    updateActive((s) => {
      const visible = s.exercises.filter((e) => !e.supersetOf || e.sets.some((x) => !x.pairedWith))
      const order = [...visible]
      const [m] = order.splice(from, 1)
      order.splice(to, 0, m)
      // each card, then the partner entries that only live under it
      const rest = s.exercises.filter((e) => !visible.includes(e))
      const out: SessionExercise[] = []
      for (const c of order) out.push(c, ...rest.filter((r) => r.supersetOf === c.id))
      out.push(...rest.filter((r) => !out.includes(r)))
      return { ...s, exercises: out }
    })

  return (
    <div className="reorder-sheet">
      <div className="grabber" />
      <h2>Reorder exercises</h2>
      <p className="tiny">Hold an exercise, then drag it into place.</p>
      <HoldReorder
        className="group ex-list reorder-list"
        items={cards}
        keyOf={(e) => e.id}
        onMove={move}
        render={(e) => {
          const ex = exMap[e.exerciseId]
          const done = e.sets.filter((x) => x.done).length
          return (
            <div className="ex-row">
              <ExerciseThumb exercise={ex} />
              <span className="label">
                <b className="ellipsis">{ex?.name ?? 'Exercise'}</b>
                <small className="num">
                  {done} of {e.sets.length} sets done
                </small>
              </span>
              <GripVertical size={20} className="reorder-grip" />
            </div>
          )
        }}
      />
      <button className="btn" onClick={pop}>
        Done
      </button>
    </div>
  )
}
