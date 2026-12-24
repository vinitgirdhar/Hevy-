import { useMemo, useState } from 'react'
import { ChevronDown, ChevronsUpDown, RefreshCw } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, ROUTINE_COLORS, toast } from '../components/ui'
import { buildPlan, planToRoutines, programsFor, recommendedProgram, type Experience, type Gear, type PlanGoal } from '../brain/plan'
import { MUSCLES, MUSCLE_IDS } from '../brain/muscles'
import type { Focus, ProgramId } from '../data/programs'
import { haptic } from '../lib/haptics'
import type { RoutineColor } from '../types'

const FOCUS: Array<[Focus, string]> = [
  ['chest', 'Chest'],
  ['back', 'Back'],
  ['shoulders', 'Shoulders'],
  ['arms', 'Arms'],
  ['legs', 'Legs'],
  ['glutes', 'Glutes'],
  ['core', 'Core'],
]
const DAY_COLORS: RoutineColor[] = ['yellow', 'blue', 'green', 'red', 'purple', 'orange']
// weekly working-set targets most hypertrophy research lands on
const LOW = 10
const HIGH = 20

/** Custom plan builder: answers → proven split → full week you can tweak exercise by exercise. */
export function PlanWizard() {
  const exMap = useExerciseMap()
  const pop = useNav((s) => s.pop)
  const [days, setDays] = useState(4)
  const [goal, setGoal] = useState<PlanGoal>('muscle')
  const [experience, setExperience] = useState<Experience>('intermediate')
  const [gear, setGear] = useState<Gear>('gym')
  const [minutes, setMinutes] = useState(60)
  const [focus, setFocus] = useState<Focus | undefined>()
  const [program, setProgram] = useState<ProgramId | undefined>()
  const [swaps, setSwaps] = useState<Record<string, number>>({})
  const [prefix, setPrefix] = useState('')
  const [showVolume, setShowVolume] = useState(false)

  const options = programsFor(days)
  const recommended = recommendedProgram(days, experience)
  const plan = useMemo(
    () => buildPlan({ days, goal, experience, gear, minutes, focus, program, swaps }, exMap),
    [days, goal, experience, gear, minutes, focus, program, swaps, exMap],
  )
  const totalSets = plan.days.reduce((a, d) => a + d.items.reduce((b, it) => b + it.sets, 0), 0)
  const trained = MUSCLE_IDS.filter((m) => plan.weeklySets[m] > 0).sort((a, b) => plan.weeklySets[b] - plan.weeklySets[a])
  const maxSets = Math.max(HIGH, ...trained.map((m) => plan.weeklySets[m]))

  // changing the shape of the week resets program choice / swaps that no longer apply
  const changeDays = (d: number) => {
    setDays(d)
    setProgram(undefined)
    setSwaps({})
  }

  const create = () => {
    const routines = planToRoutines(plan, prefix.trim())
    useStore.getState().addRoutines(routines)
    haptic()
    toast(`${routines.length} workouts added`)
    pop()
  }

  return (
    <>
    <div className="scroll plan">
      <NavHeader title="Custom Plan" />

      <div className="group settings-list">
        <Pick label="Days per week" value={String(days)} onChange={(v) => changeDays(Number(v))} options={[2, 3, 4, 5, 6].map((d) => [String(d), `${d} days`])} />
        <Pick label="Goal" value={goal} onChange={(v) => setGoal(v as PlanGoal)} options={[['muscle', 'Build muscle'], ['strength', 'Strength'], ['general', 'Fitness']]} />
        <Pick
          label="Experience"
          value={experience}
          onChange={(v) => {
            setExperience(v as Experience)
            setProgram(undefined)
          }}
          options={[['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]}
        />
        <Pick
          label="Equipment"
          value={gear}
          onChange={(v) => {
            setGear(v as Gear)
            setSwaps({})
          }}
          options={[['gym', 'Full gym'], ['dumbbells', 'Dumbbells'], ['bodyweight', 'Bodyweight']]}
        />
        <Pick label="Session length" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} options={[30, 45, 60, 75, 90].map((m) => [String(m), `${m} min`])} />
        <Pick label="Priority muscle" value={focus ?? ''} onChange={(v) => setFocus((v || undefined) as Focus | undefined)} options={[['', 'None'], ...FOCUS]} />
        <Pick
          label="Program"
          value={plan.program.id}
          onChange={(v) => {
            setProgram(v as ProgramId)
            setSwaps({})
          }}
          options={options.map((p) => [p.id, p.id === recommended.id ? `${p.name} ★` : p.name])}
        />
      </div>
      <p className="tiny" style={{ margin: '8px 6px 0' }}>
        {plan.program.blurb}
      </p>

      <div className="section-title">
        <span>Your week</span>
        <span className="tiny num">
          {totalSets} sets · ~{plan.days.reduce((a, d) => a + d.minutes, 0)} min
        </span>
      </div>
      <div className="stack">
        {plan.days.map((d, di) => (
          <div key={di} className="card plan-day">
            <div className="hstack" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <div className="hstack" style={{ gap: 10 }}>
                <span className="day-badge num" style={{ background: ROUTINE_COLORS[DAY_COLORS[di % DAY_COLORS.length]] }}>
                  {di + 1}
                </span>
                <b style={{ fontSize: 17 }}>{d.name}</b>
              </div>
              <span className="tiny num">~{d.minutes} min</span>
            </div>
            {d.items.map((it) => (
              <button
                key={it.key}
                className="plan-ex"
                disabled={it.alternatives < 2}
                onClick={() => {
                  haptic()
                  setSwaps((s) => ({ ...s, [it.key]: (s[it.key] ?? 0) + 1 }))
                }}
              >
                <span className="name ellipsis">{exMap[it.exerciseId]?.name}</span>
                <span className="num scheme">
                  {it.sets} × {it.reps}
                </span>
                {it.alternatives > 1 && <RefreshCw size={13} className="chev" />}
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="tiny" style={{ margin: '10px 6px 0', textAlign: 'center' }}>
        Tap an exercise to swap it
      </p>

      <button className="preview-toggle" onClick={() => setShowVolume(!showVolume)} aria-expanded={showVolume}>
        <span>Weekly sets per muscle</span>
        <ChevronDown size={18} style={{ transform: showVolume ? 'rotate(180deg)' : undefined, transition: 'transform .3s var(--ios)' }} />
      </button>
      {showVolume && (
        <div className="card" style={{ marginTop: 8 }}>
          {trained.map((mId) => {
            const v = Math.round(plan.weeklySets[mId] * 10) / 10
            const color = v < LOW ? 'var(--warn)' : v > HIGH ? 'var(--bad)' : 'var(--good)'
            return (
              <div key={mId} className="vol-row">
                <span className="vol-name">{MUSCLES[mId].name}</span>
                <span className="vol-track">
                  <span className="vol-band" style={{ left: `${(LOW / maxSets) * 100}%`, width: `${((HIGH - LOW) / maxSets) * 100}%` }} />
                  <i style={{ width: `${Math.min(100, (v / maxSets) * 100)}%`, background: color }} />
                </span>
                <span className="num tiny vol-num">{v}</span>
              </div>
            )
          })}
          <div className="tiny" style={{ marginTop: 10 }}>
            Target {LOW}–{HIGH} sets a week. Secondary muscles count half.
          </div>
        </div>
      )}

      <input className="field" style={{ marginTop: 16 }} placeholder="Name prefix (optional), e.g. Winter Bulk" value={prefix} maxLength={24} onChange={(e) => setPrefix(e.target.value)} />

    </div>
      {/* pinned to the sheet bottom, outside the zoomed scroller (sticky drifted on iPhone) */}
      <div className="picker-cta">
        <button className="btn" onClick={create}>
          Create {plan.days.length} Workouts
        </button>
      </div>
    </>
  )
}

/** iOS-settings-style row: label left, value right, native picker on tap. */
function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  return (
    <label className="row plain pick-row">
      <span className="label">{label}</span>
      <span className="value">
        {options.find(([v]) => v === value)?.[1]}
        <ChevronsUpDown size={15} className="chev" />
      </span>
      <select
        value={value}
        onChange={(e) => {
          haptic()
          onChange(e.target.value)
        }}
        aria-label={label}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}
