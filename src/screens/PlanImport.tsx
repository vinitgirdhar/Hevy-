import { useShallow } from 'zustand/react/shallow'
import { useEffect, useMemo, useState } from 'react'
import { Check, Sparkles } from '../components/icons'
import { useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, toast } from '../components/ui'
import { ask } from '../components/Confirm'
import { haptic } from '../lib/haptics'
import { extractPlan, resolveExercises, toRoutines } from '../lib/planImport'
import { MUSCLES } from '../brain/muscles'

const STEPS = ['Reading the plan', 'Matching exercises', 'Building your workouts']

/**
 * Pasted AI reply → preview → saved workouts. A short "building" sequence plays first so the switch from
 * chat text to real workouts reads as the app doing the work, then every day is shown before anything saves.
 */
export function PlanImport({ text }: { text: string }) {
  const { exercises, routines, saveExercise, addRoutines, deleteRoutine } = useStore(
    useShallow((s) => ({
      exercises: s.exercises,
      routines: s.routines,
      saveExercise: s.saveExercise,
      addRoutines: s.addRoutines,
      deleteRoutine: s.deleteRoutine,
    })),
  )
  const { clearStack } = useNav.getState() // actions only: never re-render on navigation
  const parsed = useMemo(() => {
    try {
      const plan = extractPlan(text)
      const resolved = resolveExercises(plan, exercises)
      return { plan, resolved }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Could not read that plan' }
    }
    // parse once per paste; the library only grows while this is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  const [step, setStep] = useState(0)
  const [replace, setReplace] = useState(false)

  useEffect(() => {
    if ('error' in parsed) return
    const t = setInterval(() => setStep((s) => (s < STEPS.length ? s + 1 : s)), 520)
    return () => clearInterval(t)
  }, [parsed])

  if ('error' in parsed) {
    return (
      <div className="scroll">
        <NavHeader title="Import plan" />
        <div className="empty">
          <h3>Couldn’t import that</h3>
          <div>{parsed.error}</div>
        </div>
      </div>
    )
  }

  const { plan, resolved } = parsed
  const fresh = [
    ...new Map(
      resolved
        .flat()
        .filter((r) => r.isNew)
        .map((r) => [r.exercise.id, r.exercise]),
    ).values(),
  ]
  const building = step < STEPS.length

  const save = async () => {
    if (replace && routines.length && !(await ask(`Replace your ${routines.length} current workouts with this plan?`, { ok: 'Replace', destructive: true })))
      return
    for (const e of fresh) saveExercise(e)
    if (replace) for (const r of routines) deleteRoutine(r.id)
    addRoutines(toRoutines(plan, resolved))
    haptic()
    toast(`${plan.days.length} workouts added`)
    clearStack({ tab: 'sets' })
  }

  return (
    <div className="scroll plan-import">
      <NavHeader title={plan.name} />

      {building ? (
        <div className="pi-building">
          <Sparkles size={34} className="pi-spark" />
          {STEPS.map((s, i) => (
            <div key={s} className={`pi-step ${i < step ? 'done' : i === step ? 'now' : ''}`}>
              <span className="pi-dot">{i < step && <Check size={14} />}</span>
              {s}
            </div>
          ))}
        </div>
      ) : (
        <>
          <p className="tiny" style={{ margin: '0 4px 14px' }}>
            {plan.days.length} workouts · {resolved.flat().length} exercises
            {fresh.length > 0 && ` · ${fresh.length} new to your library`}
          </p>
          {plan.days.map((day, i) => (
            <div key={i} className="card pi-day" style={{ animationDelay: `${i * 60}ms` }}>
              <b>{day.name}</b>
              {resolved[i].map((r, j) => (
                <div key={j} className="pi-ex">
                  <span className="ellipsis">
                    {r.exercise.name}
                    {r.isNew && <span className="tag accent">New</span>}
                    <small>{r.exercise.primary.map((m) => MUSCLES[m].name).join(', ') || 'Muscles unknown'}</small>
                  </span>
                  <span className="num">
                    {r.plan.sets} × {r.plan.reps}
                  </span>
                </div>
              ))}
            </div>
          ))}
          {routines.length > 0 && (
            <label className="row card pi-replace">
              <span className="label">
                Replace my current workouts
                <small>Otherwise the plan is added next to them</small>
              </span>
              <input type="checkbox" className="switch" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            </label>
          )}
          <button className="btn" style={{ marginTop: 16 }} onClick={save}>
            <Check size={20} /> {replace ? 'Replace with' : 'Add'} {plan.days.length} workouts
          </button>
        </>
      )}
    </div>
  )
}
