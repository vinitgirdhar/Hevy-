import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Ellipsis,
  Hand,
  Layers,
  LineChart,
  ListFilter,
  PersonStanding,
  Plus,
  Repeat2,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { toast } from '../components/ui'
import { SwipeRow } from '../components/SwipeRow'
import { EmptySets } from '../components/EmptySets'
import { Bars, Sparkline } from '../components/Charts'
import { Bars5, MiniBody, STATE_COLOR, STATE_LABEL } from '../components/BodyMap'
import { useMuscles } from './BodyTab'
import { MUSCLES } from '../brain/muscles'
import { e1rm } from '../brain/recovery'
import { EQUIPMENT_LABEL } from '../data/exercises'
import { fmtDate, fmtNum, fmtTime, fmtSet } from '../lib/format'
import { haptic } from '../lib/haptics'
import { TILE } from '../theme'
import type { Session, SetEntry } from '../types'
import { groupByDay, loggedSets, type DayGroup, type LoggedSet } from '../brain/history'
import { ask } from '../components/Confirm'
import { load } from '../brain/bodyweight'
import { fmtVolume, fmtWeight, toShown, weightUnit } from '../lib/units'

function gap(ms: number): string {
  const s = Math.round(ms / 1000)
  return `+ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

type Pane = 'sets' | 'chart' | 'muscles' | 'records'
const PANES: Array<{ id: Pane; label: string; Icon: typeof Dumbbell }> = [
  { id: 'sets', label: 'Sets', Icon: Dumbbell },
  { id: 'chart', label: 'Chart', Icon: LineChart },
  { id: 'muscles', label: 'Muscles', Icon: PersonStanding },
  { id: 'records', label: 'Records', Icon: Trophy },
]
const TIP_KEY = 'hevy-tip-repeat'

function useAllSessions(): Session[] {
  const sessions = useStore((s) => s.sessions)
  const active = useStore((s) => s.active)
  return useMemo(() => (active ? [...sessions, active] : sessions), [sessions, active])
}

/** Exercise page: full set history by day, rest gaps, PRs, charts, muscles and records. */
export function ExerciseDetail({ id }: { id: string }) {
  const ex = useStore((s) => s.exercises.find((e) => e.id === id))
  const all = useAllSessions()
  const { push, pop } = useNav()
  const [pane, setPane] = useState<Pane>('sets')
  const [newestFirst, setNewestFirst] = useState(true)
  const [menu, setMenu] = useState(false)
  const [tip, setTip] = useState(() => !localStorage.getItem(TIP_KEY))
  const logged = useMemo(() => loggedSets(all, id), [all, id])
  const days = useMemo(() => groupByDay(logged), [logged])
  if (!ex) return null

  const last = logged[logged.length - 1]?.set
  const repeat = (s?: SetEntry) => {
    if (!s) return toast('Log a set first')
    haptic()
    useStore.getState().logSet(id, s.weight, s.reps, s.effort)
    toast(`Logged ${fmtSet(s)}`)
  }
  const remove = (l: LoggedSet) => {
    const before = useStore.getState().sessions.find((x) => x.id === l.sessionId)
    useStore.getState().deleteSet(l.sessionId, l.set.id)
    if (before)
      toast('Set deleted', {
        label: 'Undo',
        onClick: () => useStore.setState((st) => ({ sessions: [...st.sessions.filter((x) => x.id !== before.id), before] })),
      })
  }

  return (
    <>
      <div className="scroll ex-page">
        <div className="topbar">
          <button className="gbtn icon glass" aria-label="Back" onClick={pop}>
            <ChevronLeft size={26} />
          </button>
          <h1 className="ex-title ellipsis">{ex.name}</h1>
          <button className="gbtn icon glass" aria-label={newestFirst ? 'Show oldest first' : 'Show newest first'} onClick={() => setNewestFirst(!newestFirst)}>
            <ListFilter size={21} style={{ transform: newestFirst ? undefined : 'scaleY(-1)', transition: 'transform .3s' }} />
          </button>
          <div style={{ position: 'relative' }}>
            <button className="gbtn icon glass" aria-label="More" onClick={() => setMenu(!menu)}>
              <Ellipsis size={22} />
            </button>
            {menu && (
              <div className="popover glass" onClick={() => setMenu(false)}>
                <button onClick={() => push({ kind: 'editSet', exerciseId: id })}>
                  <Plus size={18} /> Log a set
                </button>
                <button
                  onClick={() => {
                    localStorage.removeItem(TIP_KEY)
                    setTip(true)
                  }}
                >
                  <Hand size={18} /> Show swipe tip
                </button>
                {ex.custom && (
                  <button
                    className="danger"
                    onClick={async () => {
                      if (!(await ask(`Delete "${ex.name}"? It is also removed from your workouts.`, { ok: 'Delete', destructive: true }))) return
                      useStore.getState().deleteExercise(ex.id)
                      pop()
                    }}
                  >
                    <Trash2 size={18} /> Delete exercise
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="pane-tabs">
          {PANES.map(({ id: p, label, Icon }) => (
            <button
              key={p}
              className={`pane-tab ${pane === p ? 'on' : ''}`}
              aria-label={label}
              onClick={() => {
                haptic()
                setPane(p)
              }}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {pane === 'sets' && (
          <>
            {tip && logged.length > 0 && (
              <div className="tip">
                <Hand size={26} color={TILE.orange} />
                <div style={{ flex: 1 }}>
                  <b>Repeat Sets Instantly</b>
                  <div className="tiny">Swipe right to record the same set again.</div>
                </div>
                <button
                  aria-label="Dismiss tip"
                  onClick={() => {
                    localStorage.setItem(TIP_KEY, '1')
                    setTip(false)
                  }}
                >
                  <X size={20} className="chev" />
                </button>
              </div>
            )}
            {!logged.length && <EmptySets title="Log Your First Set" subtitle="After you complete it, tap +." />}
            {(newestFirst ? [...days].reverse() : days).map((g) => (
              <section key={g.day} className="day">
                <div className="day-head">
                  <span>
                    {fmtDate(g.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} <ChevronRight size={16} className="chev" />
                  </span>
                  {g.volumePR && (
                    <span className="pr-badge">
                      <Trophy size={13} /> Volume
                    </span>
                  )}
                </div>
                <div className="day-sets">
                  {g.sets.map((l, i) => (
                    <SwipeRow
                      key={l.set.id}
                      start={{ label: 'Repeat', icon: <Repeat2 />, color: TILE.green, onTrigger: () => repeat(l.set) }}
                      end={{ label: 'Delete', icon: <Trash2 />, color: TILE.red, destructive: true, onTrigger: () => remove(l) }}
                    >
                      <button className="set-line" onClick={() => push({ kind: 'editSet', exerciseId: id, sessionId: l.sessionId, setId: l.set.id })}>
                        <span className="idx num">{i + 1}</span>
                        {i === 0 || l.t - g.sets[i - 1].t > 30 * 60e3 ? (
                          <span className="when num">{fmtTime(l.t)}</span>
                        ) : (
                          <span className="gap-pill num">{gap(l.t - g.sets[i - 1].t)}</span>
                        )}
                        {l.pr && <Trophy size={20} className="trophy" />}
                        {l.set.warmup && <span className="tag">W</span>}
                        {l.set.tag && <span className="tag">{l.set.tag === 'drop' ? 'Drop' : 'Fail'}</span>}
                        <span style={{ flex: 1 }} />
                        <span className="val num">
                          {l.set.reps || !l.set.effort ? l.set.reps : `${l.set.effort}/5`}
                          <small>{l.set.reps || !l.set.effort ? ' rep' : ' effort'}</small>
                        </span>
                        <span className="val num" style={{ minWidth: 86 }}>
                          {fmtNum(toShown(l.set.weight))}
                          <small> {weightUnit()}</small>
                        </span>
                        <ChevronRight size={18} className="chev" />
                      </button>
                    </SwipeRow>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}

        {pane === 'chart' && <ChartPane logged={logged} days={days} />}
        {pane === 'muscles' && <MusclesPane id={id} />}
        {pane === 'records' && <RecordsPane logged={logged} days={days} />}

        <div className="tiny" style={{ textAlign: 'center', marginTop: 8 }}>
          {[...ex.primary.map((m) => MUSCLES[m].name), EQUIPMENT_LABEL[ex.equipment]].join(' · ')}
        </div>
      </div>
      <div className="fab-row docked">
        <button className="fab" aria-label="Log a set" onClick={() => push({ kind: 'record', exerciseId: id }, 'half')}>
          <Plus size={34} strokeWidth={2.6} />
        </button>
        <button className="gbtn icon glass fab-mini" aria-label="Repeat last set" onClick={() => repeat(last)}>
          <Layers size={22} />
        </button>
      </div>
    </>
  )
}

function ChartPane({ logged, days }: { logged: LoggedSet[]; days: DayGroup[] }) {
  const working = logged.filter((l) => !l.set.warmup)
  if (!working.length) return <div className="empty">Charts appear after your first sets.</div>
  const recent = days.slice(-10)
  const bestPerDay = recent.map((d) => Math.max(0, ...d.sets.map((l) => e1rm(l.set.weight, l.set.reps))))
  const best = Math.max(...working.map((l) => e1rm(l.set.weight, l.set.reps)))
  return (
    <div className="stack">
      <div className="card">
        <div className="tiny">Estimated 1RM</div>
        <div className="bigstat num" style={{ fontSize: 38, margin: '4px 0 10px' }}>
          {fmtNum(Math.round(toShown(best)))} <small className="tiny">{weightUnit()}</small>
        </div>
        {bestPerDay.length > 1 ? <Sparkline points={bestPerDay} height={80} /> : <div className="tiny">Log another day to see a trend.</div>}
      </div>
      <div className="card">
        <div className="tiny" style={{ marginBottom: 12 }}>
          Volume per day
        </div>
        <Bars data={recent.map((d) => ({ start: d.day, value: d.volume }))} label={(p) => fmtDate(p.start, { day: 'numeric', month: 'numeric' })} />
      </div>
    </div>
  )
}

function MusclesPane({ id }: { id: string }) {
  const ex = useExerciseMap()[id]
  const statuses = useMuscles(Math.ceil(Date.now() / 60000) * 60000)
  const push = useNav((s) => s.push)
  const rows = [...ex.primary.map((m) => [m, 'Primary'] as const), ...ex.secondary.map((m) => [m, 'Secondary · half load'] as const)]
  return (
    <div className="stack" style={{ gap: 10 }}>
      {rows.map(([m, role]) => {
        const s = statuses.find((x) => x.id === m)!
        return (
          <button
            key={m}
            className="card hstack"
            style={{ padding: '10px 16px', width: '100%', textAlign: 'left' }}
            onClick={() => push({ kind: 'muscle', id: m, at: Date.now() }, 'sheet')}
          >
            <MiniBody status={s} mode="freshness" />
            <div style={{ flex: 1 }}>
              <b>{s.name}</b>
              <div className="tiny">
                {role} ·{' '}
                <span style={{ color: s.state === 'fresh' ? 'var(--good)' : STATE_COLOR[s.state] }}>
                  {s.state === 'fresh' ? 'Recovered' : STATE_LABEL[s.state]} {s.pct}%
                </span>
              </div>
            </div>
            <Bars5 status={s} />
          </button>
        )
      })}
    </div>
  )
}

function RecordsPane({ logged, days }: { logged: LoggedSet[]; days: DayGroup[] }) {
  const working = logged.filter((l) => !l.set.warmup)
  if (!working.length) return <div className="empty">Records appear after your first sets.</div>
  const by = (score: (l: LoggedSet) => number) => working.reduce((b, l) => (score(l) > score(b) ? l : b))
  const est = by((l) => e1rm(l.set.weight, l.set.reps))
  const heavy = by((l) => l.set.weight)
  const reps = by((l) => l.set.reps)
  const vol = by((l) => load(l.set) * l.set.reps)
  const bestDay = days.reduce((b, d) => (d.volume > b.volume ? d : b))
  const rows: Array<[string, string, number, string]> = [
    ['Estimated 1RM', fmtWeight(Math.round(e1rm(est.set.weight, est.set.reps))), est.t, TILE.yellow],
    ['Heaviest weight', fmtSet(heavy.set), heavy.t, TILE.orange],
    ['Most reps', `${reps.set.reps} reps @ ${fmtWeight(reps.set.weight)}`, reps.t, TILE.red],
    ['Best set volume', fmtVolume(load(vol.set) * vol.set.reps), vol.t, TILE.blue],
    ['Best day volume', fmtVolume(bestDay.volume), bestDay.day, TILE.green],
  ]
  return (
    <div className="group">
      {rows.map(([k, v, t, c]) => (
        <div key={k} className="row plain" style={{ minHeight: 64 }}>
          <span className="tile" style={{ background: c }}>
            <Trophy />
          </span>
          <span className="label">
            {k}
            <small>{fmtDate(t, { day: 'numeric', month: 'short', year: 'numeric' })}</small>
          </span>
          <span className="value num" style={{ color: 'var(--text)', fontWeight: 600 }}>
            {v}
          </span>
        </div>
      ))}
      <div className="row plain">
        <span className="label tiny">
          {working.length} working sets · {days.length} days logged
        </span>
      </div>
    </div>
  )
}
