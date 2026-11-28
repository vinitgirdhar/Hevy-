import { useMemo, useRef, useState, type ReactElement } from 'react'
import { Check, Plus, Search, Trash2, X } from 'lucide-react'
import { useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Row, toast } from '../components/ui'
import { SwipeRow } from '../components/SwipeRow'
import { TILE } from '../theme'
import { MUSCLES, MUSCLE_IDS, inferSecondary } from '../brain/muscles'
import { MusclePickerMap } from '../components/BodyMap'
import { EQUIPMENT_LABEL } from '../data/exercises'
import { uid } from '../lib/format'
import { haptic } from '../lib/haptics'
import type { Equipment, Exercise, MuscleId } from '../types'

/** Filtered list, its search + muscle controls, and `nextSearch` (clear the query and put the cursor back in the box). */
function useFiltered(): [Exercise[], ReactElement, () => void] {
  const exercises = useStore((s) => s.exercises)
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [muscle, setMuscle] = useState<MuscleId | 'all'>('all')
  const list = useMemo(
    () =>
      exercises
        .filter((e) => (muscle === 'all' || e.primary.includes(muscle)) && e.name.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, q, muscle],
  )
  const controls = (
    <>
      <div className="search">
        <Search size={18} />
        <input ref={input} className="field" enterKeyHint="search" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="chips" style={{ marginBottom: 14 }}>
        {(['all', ...MUSCLE_IDS] as const).map((m) => (
          <button key={m} className={`chip ${muscle === m ? 'on' : ''}`} onClick={() => setMuscle(m)}>
            {m === 'all' ? 'All' : MUSCLES[m].name}
          </button>
        ))}
      </div>
    </>
  )
  // only after a typed search: browsing the list shouldn't pop the keyboard up
  const nextSearch = () => {
    if (!q) return
    setQ('')
    // same tap as the pick, so iOS lets the keyboard come straight back
    input.current?.focus({ preventScroll: true })
    input.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  return [list, controls, nextSearch]
}

const sub = (e: Exercise) => `${e.primary.map((m) => MUSCLES[m].name).join(', ')} · ${EQUIPMENT_LABEL[e.equipment]}`

export function ExercisesScreen() {
  const push = useNav((s) => s.push)
  const [list, controls] = useFiltered()
  return (
    <div className="scroll">
      <NavHeader
        title="My Exercises"
        right={
          <button className="gbtn icon glass" aria-label="New exercise" onClick={() => push({ kind: 'exerciseNew' }, 'sheet')}>
            <Plus size={22} />
          </button>
        }
      />
      {controls}
      <div className="group">
        {list.map((e) => (
          <SwipeRow
            key={e.id}
            start={{ label: 'Open', icon: <Search />, color: TILE.blue, onTrigger: () => push({ kind: 'exercise', id: e.id }) }}
            end={
              e.custom
                ? {
                    label: 'Delete',
                    icon: <Trash2 />,
                    color: TILE.red,
                    destructive: true,
                    onTrigger: () => {
                      useStore.getState().deleteExercise(e.id)
                      toast(`Deleted ${e.name}`, { label: 'Undo', onClick: () => useStore.getState().saveExercise(e) })
                    },
                  }
                : undefined
            }
          >
            <Row
              className="plain"
              label={e.name}
              sub={sub(e)}
              chevron
              onClick={() => push({ kind: 'exercise', id: e.id })}
              value={e.custom ? <span className="tag accent">Custom</span> : undefined}
            />
          </SwipeRow>
        ))}
      </div>
    </div>
  )
}

export function ExercisePicker({ onPick }: { onPick: (ids: string[]) => void }) {
  const { pop, push } = useNav()
  const [list, controls, nextSearch] = useFiltered()
  const [picked, setPicked] = useState<string[]>([])
  const toggle = (id: string) => {
    haptic()
    const adding = !picked.includes(id)
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
    if (adding) nextSearch() // picked from a search: ready for the next one
  }
  return (
    <>
      <div className="scroll">
        <NavHeader
          title="Add Exercises"
          right={
            <button className="gbtn icon glass" aria-label="New exercise" onClick={() => push({ kind: 'exerciseNew' }, 'sheet')}>
              <Plus size={22} />
            </button>
          }
        />
        {controls}
        <div className="group" style={{ marginBottom: 90 }}>
          {list.map((e) => (
            <Row
              key={e.id}
              className="plain"
              label={e.name}
              sub={sub(e)}
              onClick={() => toggle(e.id)}
              value={
                picked.includes(e.id) ? (
                  <span className="check on" style={{ width: 30, height: 30, borderRadius: 30 }}>
                    <Check size={18} />
                  </span>
                ) : (
                  <span className="check" style={{ width: 30, height: 30, borderRadius: 30 }} />
                )
              }
            />
          ))}
        </div>
      </div>
      {/* pinned to the bottom of the sheet (outside the scroller), appears once something is picked */}
      {picked.length > 0 && (
        <div className="picker-cta">
          <button
            className="btn"
            onClick={() => {
              onPick(picked)
              pop()
            }}
          >
            <Check size={20} /> Add {picked.length} exercise{picked.length === 1 ? '' : 's'}
          </button>
        </div>
      )}
    </>
  )
}

export function ExerciseNew() {
  const saveExercise = useStore((s) => s.saveExercise)
  const exercises = useStore((s) => s.exercises)
  const pop = useNav((s) => s.pop)
  const [name, setName] = useState('')
  const [equipment, setEquipment] = useState<Equipment>('dumbbell')
  const [primary, setPrimary] = useState<MuscleId[]>([])
  // helpers are worked out from what you pick, so a beginner only answers "what does it train?"
  const helpers = useMemo(() => inferSecondary(primary), [primary])

  const toggle = (m: MuscleId) => {
    haptic()
    setPrimary((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]))
  }

  const save = () => {
    const n = name.trim()
    if (!n) return toast('Name the exercise')
    if (!primary.length) return toast('Tap the muscles it trains')
    if (exercises.some((e) => e.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already in your list`)
    saveExercise({ id: uid(), name: n, equipment, primary, secondary: helpers, custom: true })
    toast('Exercise added')
    pop()
  }

  return (
    <div className="scroll">
      <NavHeader
        title="New Exercise"
        right={
          <button className="gbtn accent" onClick={save}>
            Save
          </button>
        }
      />
      <input className="field" placeholder="Exercise name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />

      <div className="section-title">Equipment</div>
      <div className="chips">
        {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((eq) => (
          <button key={eq} className={`chip ${equipment === eq ? 'on' : ''}`} onClick={() => setEquipment(eq)}>
            {EQUIPMENT_LABEL[eq]}
          </button>
        ))}
      </div>

      <div className="section-title">
        <span>What does it train?</span>
        <span className="tiny">tap the body</span>
      </div>
      <MusclePickerMap picked={primary} helpers={helpers} onToggle={toggle} />

      <div className="ex-new-picked">
        {primary.length ? (
          <>
            <div className="chips">
              {primary.map((m) => (
                <button key={m} className="chip on" onClick={() => toggle(m)} aria-label={`Remove ${MUSCLES[m].name}`}>
                  {MUSCLES[m].name} <X size={14} />
                </button>
              ))}
            </div>
            {helpers.length > 0 && <p className="tiny">Also works {helpers.map((m) => MUSCLES[m].name).join(', ')} (added for you)</p>}
          </>
        ) : (
          <p className="tiny">Tap one or more muscles on the figure. Helper muscles are added for you.</p>
        )}
      </div>

      <details className="ex-new-list">
        <summary className="tiny">Or pick from a list</summary>
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {MUSCLE_IDS.map((m) => (
            <button key={m} className={`chip ${primary.includes(m) ? 'on' : ''}`} onClick={() => toggle(m)}>
              {MUSCLES[m].name}
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}
