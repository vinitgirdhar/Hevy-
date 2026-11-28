import { useMemo, useRef, useState, type ReactElement } from 'react'
import { Check, Library, Plus, Search, Trash2 } from 'lucide-react'
import { useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Row, toast } from '../components/ui'
import { SwipeRow } from '../components/SwipeRow'
import { TILE } from '../theme'
import { MUSCLES, MUSCLE_IDS, inferSecondary } from '../brain/muscles'
import { MusclePickerMap } from '../components/BodyMap'
import { guessExercise } from '../brain/guessExercise'
import { EQUIPMENT_LABEL } from '../data/exercises'
import { uid } from '../lib/format'
import { haptic } from '../lib/haptics'
import type { Equipment, Exercise, MuscleId } from '../types'

/** Exercises you've actually touched: logged, in a saved workout, made yourself, or set to failure mode. */
function useMine(): Set<string> {
  const { sessions, routines, active, exercises } = useStore()
  return useMemo(() => {
    const ids = new Set<string>()
    for (const s of active ? [...sessions, active] : sessions) for (const e of s.exercises) ids.add(e.exerciseId)
    for (const r of routines) for (const e of r.exercises) ids.add(e.exerciseId)
    for (const e of exercises) if (e.custom || e.toFailure) ids.add(e.id)
    return ids
  }, [sessions, routines, active, exercises])
}

export function useMyExerciseCount(): number {
  const mine = useMine()
  const exercises = useStore((s) => s.exercises)
  return exercises.filter((e) => mine.has(e.id)).length
}

interface Filtered {
  list: Exercise[]
  controls: ReactElement
  /** clear the query and put the cursor back in the box */
  nextSearch: () => void
  q: string
}

/** Filtered list (optionally only `only`) with its search + muscle controls. */
function useFiltered(only?: Set<string>): Filtered {
  const all = useStore((s) => s.exercises)
  const exercises = useMemo(() => (only ? all.filter((e) => only.has(e.id)) : all), [all, only])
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
  return { list, controls, nextSearch, q }
}

const sub = (e: Exercise) => `${e.primary.map((m) => MUSCLES[m].name).join(', ')} · ${EQUIPMENT_LABEL[e.equipment]}`

export function ExercisesScreen({ library = false }: { library?: boolean }) {
  const push = useNav((s) => s.push)
  const mine = useMine()
  const total = useStore((s) => s.exercises.length)
  const { list, controls, q } = useFiltered(library ? undefined : mine)
  return (
    <div className="scroll">
      <NavHeader
        title={library ? 'Exercise Library' : 'My Exercises'}
        right={
          <button className="gbtn icon glass" aria-label="New exercise" onClick={() => push({ kind: 'exerciseNew' }, 'sheet')}>
            <Plus size={22} />
          </button>
        }
      />
      {controls}
      {!library && !list.length && (
        <p className="empty tiny">{q ? `No “${q}” in your exercises yet.` : 'Exercises you log or add to a workout show up here.'}</p>
      )}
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
      {!library && (
        <div className="group" style={{ marginTop: 18 }}>
          <Row
            tint={TILE.blue}
            icon={<Library />}
            label="Browse exercise library"
            value={total}
            chevron
            onClick={() => push({ kind: 'exercises', library: true })}
          />
        </div>
      )}
    </div>
  )
}

export function ExercisePicker({ onPick }: { onPick: (ids: string[]) => void }) {
  const { pop, push } = useNav()
  const { list, controls, nextSearch, q } = useFiltered()
  const all = useStore((s) => s.exercises)
  const saveExercise = useStore((s) => s.saveExercise)
  const [picked, setPicked] = useState<string[]>([])
  const typed = q.trim()
  const exact = !!typed && all.some((e) => e.name.toLowerCase() === typed.toLowerCase())
  const quickGuess = useMemo(() => (typed && !exact ? guessExercise(typed, all) : undefined), [typed, exact, all])
  // not in the library: create it from the name alone and pick it, no form
  const addTyped = () => {
    const e = exerciseFromName(typed, all)
    saveExercise(e)
    haptic()
    setPicked((p) => [...p, e.id])
    toast(`${e.name} added`)
    nextSearch()
  }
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
        {quickGuess && (
          <div className="group" style={{ marginBottom: 12 }}>
            <Row
              tone="accent"
              icon={<Plus size={22} />}
              label={`Add “${typed}”`}
              sub={
                quickGuess.primary.length
                  ? `New · ${[...quickGuess.primary, ...quickGuess.secondary]
                      .map((m) => MUSCLES[m].name)
                      .slice(0, 3)
                      .join(', ')}`
                  : 'New exercise'
              }
              onClick={addTyped}
            />
          </div>
        )}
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

/** Build a custom exercise from just a name; muscles + equipment are guessed (see brain/guessExercise). */
export function exerciseFromName(name: string, library: Exercise[]): Exercise {
  const g = guessExercise(name, library)
  return { id: uid(), name: name.trim(), equipment: g.equipment, primary: g.primary, secondary: g.secondary, custom: true }
}

export function ExerciseNew({ name: initial = '', onCreated }: { name?: string; onCreated?: (id: string) => void }) {
  const saveExercise = useStore((s) => s.saveExercise)
  const exercises = useStore((s) => s.exercises)
  const pop = useNav((s) => s.pop)
  const [name, setName] = useState(initial)
  const guess = useMemo(() => guessExercise(name, exercises), [name, exercises])
  // only set once you open "Adjust"; until then the guess is used
  const [own, setOwn] = useState<{ primary: MuscleId[]; equipment: Equipment } | null>(null)
  const primary = own?.primary ?? guess.primary
  const equipment = own?.equipment ?? guess.equipment
  const helpers = useMemo(() => (own ? inferSecondary(own.primary) : guess.secondary), [own, guess])

  const adjust = () => setOwn((o) => o ?? { primary: guess.primary, equipment: guess.equipment })
  const toggle = (m: MuscleId) => {
    haptic()
    setOwn((o) => {
      const base = o ?? { primary: guess.primary, equipment: guess.equipment }
      return { ...base, primary: base.primary.includes(m) ? base.primary.filter((x) => x !== m) : [...base.primary, m] }
    })
  }

  const save = () => {
    const n = name.trim()
    if (!n) return toast('Name the exercise')
    if (exercises.some((e) => e.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already in your list`)
    const e: Exercise = { id: uid(), name: n, equipment, primary, secondary: helpers, custom: true }
    saveExercise(e)
    toast(`${n} added`)
    pop()
    onCreated?.(e.id)
  }

  const trains = [...primary, ...helpers].map((m) => MUSCLES[m].name)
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
      <input
        className="field"
        placeholder="Exercise name, e.g. Cable Row"
        value={name}
        maxLength={50}
        autoFocus={!initial}
        enterKeyHint="done"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      {name.trim() && (
        <div className="card guess-card">
          <div className="guess-line">
            <span className="tiny">Trains</span>
            <b>{trains.length ? trains.slice(0, 4).join(', ') : 'Not sure yet'}</b>
          </div>
          <div className="guess-line">
            <span className="tiny">Equipment</span>
            <b>{EQUIPMENT_LABEL[equipment]}</b>
          </div>
          {guess.like && !own && <p className="tiny">Same muscles as {guess.like}</p>}
        </div>
      )}

      {!own ? (
        <button className="guess-adjust tiny" onClick={adjust}>
          {name.trim() && !primary.length ? 'Pick the muscles' : 'Adjust muscles or equipment'}
        </button>
      ) : (
        <>
          <div className="section-title">Equipment</div>
          <div className="chips">
            {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((eq) => (
              <button key={eq} className={`chip ${equipment === eq ? 'on' : ''}`} onClick={() => setOwn({ primary, equipment: eq })}>
                {EQUIPMENT_LABEL[eq]}
              </button>
            ))}
          </div>
          <div className="section-title">
            <span>What does it train?</span>
            <span className="tiny">tap the body</span>
          </div>
          <MusclePickerMap picked={primary} helpers={helpers} onToggle={toggle} />
        </>
      )}
    </div>
  )
}
