import { useShallow } from 'zustand/react/shallow'
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { Check, Library, Plus, Search, Trash2 } from '../components/icons'
import { useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Row, Segmented, toast } from '../components/ui'
import { SwipeRow } from '../components/SwipeRow'
import { TILE } from '../theme'
import { MUSCLES, MUSCLE_IDS, inferSecondary } from '../brain/muscles'
import { ExerciseThumb, MusclePickerMap } from '../components/BodyMap'
import { guessExercise } from '../brain/guessExercise'
import { EQUIPMENT_LABEL } from '../data/exercises'
import { bodyweightShare, shareFromName } from '../brain/bodyweight'
import { ago, fmtNum, uid } from '../lib/format'
import { toShown, weightUnit } from '../lib/units'
import { haptic } from '../lib/haptics'
import { searchExercises } from '../lib/search'
import type { Equipment, Exercise, MuscleId } from '../types'
import { GlassLabel } from '../components/GlassDiv'

/** Exercises you've actually touched: logged, in a saved workout, made yourself, or set to failure mode. */
function useMine(): Set<string> {
  const { sessions, routines, active, exercises } = useStore(
    useShallow((s) => ({ sessions: s.sessions, routines: s.routines, active: s.active, exercises: s.exercises })),
  )
  return useMemo(() => {
    const ids = new Set<string>()
    for (const s of active ? [...sessions, active] : sessions) for (const e of s.exercises) ids.add(e.exerciseId)
    for (const r of routines) for (const e of r.exercises) ids.add(e.exerciseId)
    for (const e of exercises) if (e.custom || e.toFailure || e.edited) ids.add(e.id)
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
  /** muscle chip chosen ('all' when none) */
  muscle: MuscleId | 'all'
}

/**
 * Long lists mount a screenful first and the rest once the open animation has played: mounting 500+ rows
 * in one go blocks the main thread for a few hundred ms, and the sheet would just appear without sliding.
 */
const FIRST_ROWS = 24
function useAfterOpen(ms = 650): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return ready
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
      searchExercises(
        q,
        exercises.filter((e) => muscle === 'all' || e.primary.includes(muscle)),
      ).sort(q.trim() ? () => 0 : (a, b) => a.name.localeCompare(b.name)), // typed: keep search ranking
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
  return { list, controls, nextSearch, q, muscle }
}

const sub = (e: Exercise) => `${e.primary.map((m) => MUSCLES[m].name).join(', ')} · ${EQUIPMENT_LABEL[e.equipment]}`

/**
 * Keeps a bottom-docked bar sitting right on top of the iOS keyboard: the layout doesn't shrink when the
 * keyboard opens (the app is a fixed full-height page), so lift the bar by the part the keyboard covers.
 */
function useKeyboardDock() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const place = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      const el = ref.current
      if (!el) return
      el.style.transform = kb > 60 ? `translateY(${-kb}px)` : ''
      el.classList.toggle('kb', kb > 60)
    }
    vv.addEventListener('resize', place)
    vv.addEventListener('scroll', place)
    place() // a bar that appears while the keyboard is already up starts above it
    return () => {
      vv.removeEventListener('resize', place)
      vv.removeEventListener('scroll', place)
    }
  }, [])
  return ref
}

/** When each exercise was last logged (latest finished set, else the session start). */
function useLastDone(): Record<string, number> {
  const sessions = useStore((s) => s.sessions)
  return useMemo(() => {
    const last: Record<string, number> = {}
    for (const s of sessions)
      for (const e of s.exercises) for (const x of e.sets) if (x.done) last[e.exerciseId] = Math.max(last[e.exerciseId] ?? 0, x.completedAt ?? s.startedAt)
    return last
  }, [sessions])
}

/**
 * My Exercises: only what you've used, most recent first, with a floating "Search or add" bar.
 * Searching also shows library matches, and a name that isn't anywhere becomes "Add …" in one tap.
 * `library` lists everything A–Z instead.
 */
export function ExercisesScreen({ library = false }: { library?: boolean }) {
  const push = useNav((s) => s.push)
  const opened = useAfterOpen()
  const all = useStore((s) => s.exercises)
  const saveExercise = useStore((s) => s.saveExercise)
  const mine = useMine()
  const last = useLastDone()
  const [q, setQ] = useState('')
  const typed = q.trim().toLowerCase()
  const dock = useKeyboardDock()

  const yours = useMemo(() => {
    const pool = library ? all : all.filter((e) => mine.has(e.id))
    if (typed) return searchExercises(typed, pool) // best match first
    return library
      ? [...pool].sort((a, b) => a.name.localeCompare(b.name))
      : pool.sort((a, b) => (last[b.id] ?? 0) - (last[a.id] ?? 0) || a.name.localeCompare(b.name))
  }, [all, mine, last, typed, library])
  const more = useMemo(
    () =>
      library || !typed
        ? []
        : searchExercises(
            typed,
            all.filter((e) => !mine.has(e.id)),
          ).slice(0, 25),
    [all, mine, typed, library],
  )
  const exact = !!typed && all.some((e) => e.name.toLowerCase() === typed)
  // matches first; "Add" leads only when nothing matched
  const addRow = typed && !exact && (
    <div className="group" style={{ margin: yours.length || more.length ? '18px 0 0' : '0 0 14px' }}>
      <Row
        tone="accent"
        icon={<Plus size={22} />}
        label={`Add “${q.trim()}”`}
        sub="New exercise · muscles worked out from the name"
        onClick={() => addTyped()}
      />
    </div>
  )

  const addTyped = () => {
    const e = exerciseFromName(q, all)
    saveExercise(e)
    haptic()
    setQ('')
    toast(`${e.name} added`)
    push({ kind: 'exercise', id: e.id })
  }

  const row = (e: Exercise) => {
    const when = last[e.id]
    return (
      <SwipeRow
        key={e.id}
        start={{ label: 'Record', icon: <Plus />, color: TILE.green, onTrigger: () => push({ kind: 'record', exerciseId: e.id }, 'half') }}
        end={
          e.custom
            ? {
                label: 'Delete',
                icon: <Trash2 />,
                color: TILE.red,
                destructive: true,
                onTrigger: () => {
                  const { routines, deleteExercise, restoreExercise } = useStore.getState()
                  deleteExercise(e.id)
                  toast(`Deleted ${e.name}`, { label: 'Undo', onClick: () => restoreExercise(e, routines) })
                },
              }
            : undefined
        }
      >
        <button className="ex-row" onClick={() => push({ kind: 'exercise', id: e.id })}>
          <ExerciseThumb exercise={e} />
          <span className="label">
            <b className="ellipsis">{e.name}</b>
            <small>{when ? ago(when) : mine.has(e.id) ? 'Not logged yet' : sub(e)}</small>
          </span>
        </button>
      </SwipeRow>
    )
  }

  return (
    <>
      <div className="scroll routine-page">
        <NavHeader
          title={library ? 'Exercise Library' : 'My Exercises'}
          right={
            <button className="gbtn icon glass" aria-label="New exercise" onClick={() => push({ kind: 'exerciseNew' }, 'sheet')}>
              <Plus size={22} />
            </button>
          }
        />

        {yours.length > 0 ? (
          <div className="group ex-list">{(opened ? yours : yours.slice(0, FIRST_ROWS)).map(row)}</div>
        ) : (
          !typed && (
            <div className="empty">
              <h3>No exercises yet</h3>
              <div>Exercises you log or add to a workout show up here.</div>
            </div>
          )
        )}

        {more.length > 0 && (
          <>
            <div className="section-title">From the library</div>
            <div className="group ex-list">{(opened ? more : more.slice(0, FIRST_ROWS)).map(row)}</div>
          </>
        )}

        {addRow}

        {!library && !typed && (
          <div className="group" style={{ marginTop: 18 }}>
            <Row
              tint={TILE.blue}
              icon={<Library />}
              label="Browse exercise library"
              value={all.length}
              chevron
              onClick={() => push({ kind: 'exercises', library: true })}
            />
          </div>
        )}
      </div>
      <div className="dock search-dock" ref={dock}>
        <GlassLabel className="dock-search glass">
          <Search size={18} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={library ? 'Search the library' : 'Search or add'}
            enterKeyHint="search"
            aria-label="Search or add an exercise"
          />
        </GlassLabel>
      </div>
    </>
  )
}

interface PickerProps {
  onPick: (ids: string[]) => void
  title?: string
  suggest?: Array<{ id: string; reason: string }>
  single?: boolean
}

export function ExercisePicker({ onPick, title = 'Add Exercises', suggest, single }: PickerProps) {
  const { pop, push } = useNav.getState() // actions only: never re-render on navigation
  // All exercises, or only yours (logged, in a saved workout, imported or made yourself); yours once you have a few
  const mine = useMine()
  const [source, setSource] = useState<'mine' | 'all'>(() => (mine.size >= 6 ? 'mine' : 'all'))
  const { list, controls, nextSearch, q, muscle } = useFiltered(source === 'mine' ? mine : undefined)
  const opened = useAfterOpen()
  const byId = useMemo(() => new Map(useStore.getState().exercises.map((e) => [e.id, e])), [])
  const choose = (id: string) => {
    haptic()
    onPick([id])
    pop()
  }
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
    if (single) return choose(e.id)
    setPicked((p) => [...p, e.id])
    toast(`${e.name} added`)
    nextSearch()
  }
  const toggle = (id: string) => {
    if (single) return choose(id)
    haptic()
    const adding = !picked.includes(id)
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
    if (adding) nextSearch() // picked from a search: ready for the next one
  }
  return (
    <>
      <div className="scroll">
        <NavHeader
          title={title}
          right={
            <button className="gbtn icon glass" aria-label="New exercise" onClick={() => push({ kind: 'exerciseNew' }, 'sheet')}>
              <Plus size={22} />
            </button>
          }
        />
        <div className="pick-source">
          <Segmented<'all' | 'mine'>
            value={source}
            onChange={setSource}
            options={[
              ['all', 'All'],
              ['mine', `My Exercises${mine.size ? ` · ${mine.size}` : ''}`],
            ]}
          />
        </div>
        {controls}
        {source === 'mine' && list.length === 0 && (
          <div className="pick-empty">
            <span className="tiny">
              {typed
                ? `“${typed}” isn’t in your exercises yet.`
                : mine.size
                  ? 'None of your exercises work this muscle.'
                  : 'Exercises you log, save in a workout, import or create show up here.'}
            </span>
            <button className="chip on" onClick={() => setSource('all')}>
              {typed ? 'Search all exercises' : 'Show all exercises'}
            </button>
          </div>
        )}
        {quickGuess && (source === 'all' || list.length === 0) && (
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
        {suggest && suggest.length > 0 && !typed && muscle === 'all' && (
          <>
            <div className="section-title">Suggested</div>
            <div className="group pick-suggest" style={{ marginBottom: 18 }}>
              {suggest.map(({ id, reason }) => {
                const e = byId.get(id)
                return e ? <Row key={id} className="plain" label={e.name} sub={reason} chevron onClick={() => choose(id)} /> : null
              })}
            </div>
            <div className="section-title">All exercises</div>
          </>
        )}
        {/* same rows as My Exercises: the muscle figure makes each one easy to tell apart at a glance */}
        <div className="group pick-list" style={{ marginBottom: 90 }}>
          {(opened ? list : list.slice(0, FIRST_ROWS)).map((e) => {
            const on = picked.includes(e.id)
            return (
              <button key={e.id} className={`ex-row ${on ? 'picked' : ''}`} onClick={() => toggle(e.id)} aria-pressed={on}>
                <ExerciseThumb exercise={e} />
                <span className="label">
                  <b className="ellipsis">{e.name}</b>
                  <small className="ellipsis">{sub(e)}</small>
                </span>
                <span className={`check ${on ? 'on' : ''}`} style={{ width: 30, height: 30, borderRadius: 30, flex: 'none' }}>
                  {on && <Check size={18} />}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {/* pinned to the bottom of the sheet (outside the scroller), appears once something is picked */}
      {picked.length > 0 && (
        <PickerCta
          count={picked.length}
          onAdd={() => {
            onPick(picked)
            pop()
          }}
        />
      )}
    </>
  )
}

/** "Add N exercises", riding on top of the keyboard while you search so you never have to close it first. */
function PickerCta({ count, onAdd }: { count: number; onAdd: () => void }) {
  const dock = useKeyboardDock()
  return (
    <div className="picker-cta" ref={dock}>
      <button
        className="btn"
        // keep the search box focused: the keyboard stays put and the tap lands on the button
        onPointerDown={(e) => e.preventDefault()}
        onClick={onAdd}
      >
        <Check size={20} /> Add {count} exercise{count === 1 ? '' : 's'}
      </button>
    </div>
  )
}

/** Build a custom exercise from just a name; muscles + equipment are guessed (see brain/guessExercise). */
export function exerciseFromName(name: string, library: Exercise[]): Exercise {
  const g = guessExercise(name, library)
  return { id: uid(), name: name.trim(), equipment: g.equipment, primary: g.primary, secondary: g.secondary, custom: true }
}

/** Share of body weight a rep lifts: the choices offered, with a familiar move for each. */
const SHARE_CHOICES: Array<[number, string]> = [
  [1, 'Pull-up'],
  [0.85, 'Squat'],
  [0.65, 'Push-up'],
  [0.5, 'Knee push-up'],
  [0.3, 'Sit-up'],
  [0, 'Hold'],
]
const nearestShare = (v: number) => SHARE_CHOICES.reduce((a, [c]) => (Math.abs(c - v) < Math.abs(a - v) ? c : a), 1)
/** a bodyweight move whose name says nothing about how much it lifts */
const DEFAULT_SHARE = 0.65

type Shape = Pick<Exercise, 'primary' | 'equipment'>

/** New exercise, or with `id` change an existing one: its name, type, equipment and muscles. */
export function ExerciseNew({ id }: { id?: string }) {
  const exercises = useStore((s) => s.exercises)
  const bodyKg = useStore((s) => s.profile.weightKg)
  const pop = useNav((s) => s.pop)
  const [editing] = useState(() => exercises.find((e) => e.id === id))
  const [name, setName] = useState(editing?.name ?? '')
  const guess = useMemo(() => guessExercise(name, exercises), [name, exercises])
  // new exercise: only set once you open "Adjust"; until then the guess is used
  const [own, setOwn] = useState<Shape | null>(editing ? { primary: editing.primary, equipment: editing.equipment } : null)
  const [ownShare, setOwnShare] = useState<number | undefined>(editing?.equipment === 'bodyweight' ? bodyweightShare(editing) : undefined)
  // switching to Bodyweight and back returns to the kit it had
  const [kit, setKit] = useState<Equipment>(editing && editing.equipment !== 'bodyweight' ? editing.equipment : 'other')
  const primary = own?.primary ?? guess.primary
  const equipment = own?.equipment ?? guess.equipment
  const share = ownShare ?? shareFromName(name) ?? DEFAULT_SHARE
  const helpers = useMemo(() => {
    if (!own) return guess.secondary
    return editing && own.primary === editing.primary ? editing.secondary : inferSecondary(own.primary)
  }, [own, guess, editing])

  const adjust = () => setOwn((o) => o ?? { primary: guess.primary, equipment: guess.equipment })
  const toggle = (m: MuscleId) => {
    haptic()
    setOwn((o) => {
      const base = o ?? { primary: guess.primary, equipment: guess.equipment }
      return { ...base, primary: base.primary.includes(m) ? base.primary.filter((x) => x !== m) : [...base.primary, m] }
    })
  }
  const setType = (type: 'weighted' | 'bodyweight') => {
    if (type === 'bodyweight' && equipment !== 'bodyweight') setKit(equipment)
    setOwn({ primary, equipment: type === 'bodyweight' ? 'bodyweight' : kit })
  }

  const save = () => {
    const n = name.trim()
    if (!n) return toast('Name the exercise')
    if (exercises.some((e) => e.id !== id && e.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already in your list`)
    // only keep the share when it differs from what the name already says
    const bwShare = own && equipment === 'bodyweight' && share !== (shareFromName(n) ?? 0) ? share : undefined
    const store = useStore.getState()
    // start from the stored copy: "to failure" may have been switched while this sheet was open
    const current = editing && store.exercises.find((e) => e.id === editing.id)
    if (current) store.editExercise({ ...current, name: n, equipment, primary, secondary: helpers, bwShare })
    else store.saveExercise({ id: uid(), name: n, equipment, primary, secondary: helpers, custom: true, bwShare })
    haptic()
    toast(editing ? `${n} updated` : `${n} added`)
    pop()
  }

  const trains = [...primary, ...helpers].map((m) => MUSCLES[m].name)
  return (
    <div className="scroll">
      <NavHeader
        title={editing ? 'Edit Exercise' : 'New Exercise'}
        right={
          <button className="gbtn accent" onClick={save}>
            Save
          </button>
        }
      />
      <input
        className="field"
        placeholder="Exercise name, e.g. Cable Row"
        aria-label="Exercise name"
        value={name}
        maxLength={50}
        autoFocus={!editing}
        enterKeyHint="done"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (editing ? e.currentTarget.blur() : save())}
      />

      {!editing && name.trim() && (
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
          {name.trim() && !primary.length ? 'Pick the muscles' : 'Adjust type, equipment or muscles'}
        </button>
      ) : (
        <>
          <div className="section-title">Type</div>
          <Segmented<'weighted' | 'bodyweight'>
            value={equipment === 'bodyweight' ? 'bodyweight' : 'weighted'}
            onChange={setType}
            options={[
              ['weighted', 'Weighted'],
              ['bodyweight', 'Bodyweight'],
            ]}
          />
          {equipment === 'bodyweight' ? (
            <>
              <p className="type-note tiny">Log just your reps. Add weight only when you wear a belt or vest.</p>
              <div className="section-title">Body weight lifted per rep</div>
              <div className="chips share-chips">
                {SHARE_CHOICES.map(([v, like]) => (
                  <button key={v} className={`chip ${nearestShare(share) === v ? 'on' : ''}`} onClick={() => (haptic(), setOwnShare(v))}>
                    {Math.round(v * 100)}% <small>{like}</small>
                  </button>
                ))}
              </div>
              <p className="type-note tiny">
                {!share
                  ? 'Body weight is not counted in the volume.'
                  : bodyKg
                    ? `Each rep counts as ${fmtNum(Math.round(toShown(share * bodyKg)))} ${weightUnit()}.`
                    : 'Set your body weight in Settings to count it.'}
              </p>
            </>
          ) : (
            <>
              <div className="section-title">Equipment</div>
              <div className="chips">
                {(Object.keys(EQUIPMENT_LABEL) as Equipment[])
                  .filter((eq) => eq !== 'bodyweight')
                  .map((eq) => (
                    <button key={eq} className={`chip ${equipment === eq ? 'on' : ''}`} onClick={() => setOwn({ primary, equipment: eq })}>
                      {EQUIPMENT_LABEL[eq]}
                    </button>
                  ))}
              </div>
            </>
          )}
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
