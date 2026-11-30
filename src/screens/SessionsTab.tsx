import { useMemo, useState } from 'react'
import { ArrowUpDown, Clock, Dumbbell, LayoutGrid, Play, Plus, Rows3, Share, Trash2, Trophy, Weight } from 'lucide-react'
import { EmptySessions } from '../components/EmptySessions'
import { RoutineIcon } from '../components/RoutineIcon'
import { startRoutine } from './Routines'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, ROUTINE_COLORS, Row } from '../components/ui'
import { sessionPRs, startOfWeek, summarize } from '../brain/stats'
import { e1rm } from '../brain/recovery'
import { fmtDate, fmtDuration, fmtNum, fmtRest, fmtTime, fmtSet } from '../lib/format'
import type { Session } from '../types'
import { TILE } from '../theme'
import { SwipeRow } from '../components/SwipeRow'
import { toast } from '../components/ui'
import { ask } from '../components/Confirm'
import { fmtVolume, toShown } from '../lib/units'

function SessionCard({ s }: { s: Session }) {
  const push = useNav((n) => n.push)
  const exMap = useExerciseMap()
  const all = useStore((st) => st.sessions)
  const color = useStore((st) => st.routines.find((r) => r.id === s.routineId)?.color)
  const sum = summarize([s])
  const prs = useMemo(() => sessionPRs(s, all), [s, all])
  return (
    <button className="card" style={{ width: '100%', textAlign: 'left', display: 'block' }} onClick={() => push({ kind: 'session', id: s.id })}>
      <div className="hstack" style={{ justifyContent: 'space-between' }}>
        <div className="hstack" style={{ minWidth: 0 }}>
          <span className="dot" style={{ background: color ? ROUTINE_COLORS[color] : 'var(--accent)' }} />
          <b style={{ fontSize: 18 }} className="ellipsis">
            {s.name}
          </b>
        </div>
        <span className="tiny">{fmtTime(s.startedAt)}</span>
      </div>
      <div className="hstack tiny num" style={{ gap: 14, margin: '8px 0 10px' }}>
        <span className="hstack" style={{ gap: 4 }}>
          <Clock size={14} color={TILE.green} />
          {fmtDuration(sum.durationMs)}
        </span>
        <span className="hstack" style={{ gap: 4 }}>
          <Weight size={14} color={TILE.blue} />
          {fmtVolume(sum.volume)}
        </span>
        <span className="hstack" style={{ gap: 4 }}>
          <Dumbbell size={14} color={TILE.red} />
          {sum.sets} sets
        </span>
        {prs.length > 0 && (
          <span className="hstack" style={{ gap: 4, color: 'var(--accent-text)' }}>
            <Trophy size={14} />
            {prs.length} PR
          </span>
        )}
      </div>
      <div className="tiny" style={{ lineHeight: 1.5 }}>
        {s.exercises.slice(0, 4).map((e) => (
          <div key={e.id} className="ellipsis">
            {e.sets.length} × {exMap[e.exerciseId]?.name ?? 'Exercise'}
          </div>
        ))}
        {s.exercises.length > 4 && <div>+{s.exercises.length - 4} more</div>}
      </div>
    </button>
  )
}

type SortMode = 'recent' | 'duration' | 'volume'
const SORT_LABEL: Record<SortMode, string> = { recent: 'Recent', duration: 'Duration', volume: 'Volume' }
const NEXT_SORT: Record<SortMode, SortMode> = { recent: 'duration', duration: 'volume', volume: 'recent' }
const SORTERS: Record<SortMode, (s: Session) => number> = {
  recent: (s) => s.startedAt,
  duration: (s) => (s.endedAt ?? s.startedAt) - s.startedAt,
  volume: (s) => summarize([s]).volume,
}

function CompactSession({ s }: { s: Session }) {
  const push = useNav((n) => n.push)
  const sum = summarize([s])
  return (
    <button className="card hstack" style={{ width: '100%', textAlign: 'left', padding: '12px 16px' }} onClick={() => push({ kind: 'session', id: s.id })}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b className="ellipsis" style={{ display: 'block' }}>
          {s.name}
        </b>
        <span className="tiny">{fmtDate(s.startedAt)}</span>
      </div>
      <span className="tiny num" style={{ textAlign: 'right' }}>
        {fmtDuration(sum.durationMs)}
        <br />
        {fmtVolume(sum.volume)}
      </span>
    </button>
  )
}

/** Half sheet: what to start. */
export function StartSessionSheet() {
  const routines = useStore((s) => s.routines)
  return (
    <div className="rec start-sheet">
      <div className="grabber" />
      <h2>Start a session</h2>
      <div className="group">
        <Row tint={TILE.green} icon={<Play />} label="Empty workout" sub="Add exercises as you go" chevron onClick={() => startRoutine()} />
        {routines.map((r) => (
          <Row
            key={r.id}
            icon={<RoutineIcon routine={r} size={22} />}
            label={r.name}
            sub={`${r.exercises.length} exercises · ${r.exercises.reduce((n, e) => n + e.sets, 0)} sets`}
            chevron
            onClick={() => startRoutine(r.id)}
          />
        ))}
      </div>
    </div>
  )
}

export function SessionsTab() {
  const allSessions = useStore((s) => s.sessions)
  const active = useStore((s) => s.active)
  const [sort, setSort] = useState<SortMode>('recent')
  const [compact, setCompact] = useState(false)
  const [filter, setFilter] = useState<string>('all')
  const sessions = useMemo(() => (filter === 'all' ? allSessions : allSessions.filter((x) => (x.routineId ?? x.name) === filter)), [allSessions, filter])
  const filters = useMemo(() => {
    const seen = new Map<string, string>()
    for (const x of allSessions) seen.set(x.routineId ?? x.name, x.name)
    return [...seen]
  }, [allSessions])
  const week = useMemo(() => summarize(sessions.filter((s) => s.startedAt >= startOfWeek(Date.now()))), [sessions])
  const weekCount = sessions.filter((s) => s.startedAt >= startOfWeek(Date.now())).length
  const groups = useMemo(() => {
    const sorted = [...sessions].sort((a, b) => SORTERS[sort](b) - SORTERS[sort](a))
    if (sort !== 'recent') return [[SORT_LABEL[sort], sorted] as [string, Session[]]]
    const out = new Map<string, Session[]>()
    for (const s of sorted) {
      const k = new Date(s.startedAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
      out.set(k, [...(out.get(k) ?? []), s])
    }
    return [...out]
  }, [sessions, sort])

  return (
    <>
      <div className="scroll">
        <div className="sess-head">
          <div>
            <div className="large-title" style={{ margin: 0 }}>
              Sessions
            </div>
            <div className="tiny">Sorted by {SORT_LABEL[sort].toLowerCase()}</div>
          </div>
          <div className="hstack" style={{ gap: 8 }}>
            <button className="gbtn icon glass" aria-label={`Sort: ${SORT_LABEL[sort]}`} onClick={() => setSort(NEXT_SORT[sort])}>
              <ArrowUpDown size={20} />
            </button>
            <button className="gbtn icon glass" aria-label={compact ? 'Card view' : 'Compact view'} onClick={() => setCompact(!compact)}>
              {compact ? <LayoutGrid size={20} /> : <Rows3 size={20} />}
            </button>
          </div>
        </div>
        {allSessions.length > 0 && (
          <div className="chips" style={{ margin: '4px -16px 14px' }}>
            <button className={`chip ${filter === 'all' ? 'on accent-chip' : ''}`} onClick={() => setFilter('all')}>
              All
            </button>
            {filters.map(([k, name]) => (
              <button key={k} className={`chip ${filter === k ? 'on accent-chip' : ''}`} onClick={() => setFilter(k)}>
                {name}
              </button>
            ))}
          </div>
        )}
        {sessions.length > 0 && (
          <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 6 }}>
            {[
              ['Workouts', String(weekCount), TILE.red],
              ['Time', fmtDuration(week.durationMs), TILE.green],
              ['Volume', fmtVolume(week.volume), TILE.blue],
            ].map(([k, v, c]) => (
              <div key={k}>
                <div className="tiny" style={{ color: c, fontWeight: 600 }}>
                  {k}
                </div>
                <b className="num" style={{ fontSize: 20 }}>
                  {v}
                </b>
              </div>
            ))}
            <div className="tiny" style={{ gridColumn: '1 / -1', marginTop: 8 }}>
              This week
            </div>
          </div>
        )}
        {!allSessions.length && <EmptySessions title="No Sessions" subtitle="Start a session to track the duration of your training." />}
        {groups.map(([month, list]) => (
          <div key={month}>
            <div className="section-title">
              <span>{month}</span>
              <span>{list.length}</span>
            </div>
            <div className="stack">
              {list.map((s) => (
                <SwipeRow
                  key={s.id}
                  className="swipe-card"
                  start={{
                    label: 'Share',
                    icon: <Share />,
                    color: TILE.blue,
                    onTrigger: () => useNav.getState().push({ kind: 'shareWorkout', id: s.id }, 'sheet'),
                  }}
                  end={{
                    label: 'Delete',
                    icon: <Trash2 />,
                    color: TILE.red,
                    destructive: true,
                    onTrigger: () => {
                      useStore.getState().deleteSession(s.id)
                      toast('Session deleted', { label: 'Undo', onClick: () => useStore.getState().restoreSession(s) })
                    },
                  }}
                >
                  {compact ? <CompactSession s={s} /> : <SessionCard s={s} />}
                </SwipeRow>
              ))}
            </div>
          </div>
        ))}
      </div>
      {!active && (
        <button className="sess-fab" aria-label="Start a session" onClick={() => useNav.getState().push({ kind: 'startSession' }, 'half')}>
          <Plus size={30} strokeWidth={2.6} />
        </button>
      )}
    </>
  )
}

export function SessionDetail({ id }: { id: string }) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id))
  const all = useStore((st) => st.sessions)
  const deleteSession = useStore((st) => st.deleteSession)
  const exMap = useExerciseMap()
  const { pop, push } = useNav()
  if (!s) return <NavHeader title="Session" />
  const sum = summarize([s])
  const prs = sessionPRs(s, all)

  return (
    <div className="scroll">
      <NavHeader
        title=""
        right={
          <button className="gbtn glass" onClick={() => push({ kind: 'shareWorkout', id: s.id }, 'sheet')}>
            <Share size={19} /> Share
          </button>
        }
      />
      <div className="large-title" style={{ marginBottom: 2 }}>
        {s.name}
      </div>
      <p className="tiny" style={{ margin: '0 6px 16px' }}>
        {fmtDate(s.startedAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {fmtTime(s.startedAt)}
      </p>
      <div className="card grid2">
        {[
          ['Duration', fmtDuration(sum.durationMs)],
          ['Volume', fmtVolume(sum.volume)],
          ['Sets', sum.sets],
          ['Reps', sum.reps],
          ['Avg Rest', fmtRest(sum.avgRestMs)],
          ['PRs', prs.length],
        ].map(([k, v]) => (
          <div key={k} className="stat">
            <div className="k">{k}</div>
            <div className="v num" style={{ fontSize: 24 }}>
              {v}
            </div>
          </div>
        ))}
      </div>

      {s.exercises.map((e) => {
        const ex = exMap[e.exerciseId]
        const top = Math.max(...e.sets.map((x) => e1rm(x.weight, x.reps)))
        return (
          <div key={e.id}>
            <div className="section-title">
              <button style={{ color: 'var(--text)', fontWeight: 650, fontSize: 17 }} onClick={() => ex && push({ kind: 'exercise', id: ex.id })}>
                {ex?.name ?? 'Exercise'}
              </button>
              {prs.includes(e.exerciseId) && (
                <span className="tag accent">
                  <Trophy size={11} /> PR
                </span>
              )}
            </div>
            <div className="group">
              {e.sets.map((set, i) => (
                <div key={set.id} className="row plain num" style={{ minHeight: 46 }}>
                  <span className="tiny" style={{ width: 22 }}>
                    {set.warmup ? 'W' : i + 1}
                  </span>
                  <span className="label">{fmtSet(set)}</span>
                  <span className="value tiny" style={e1rm(set.weight, set.reps) === top && top > 0 ? { color: 'var(--accent-text)' } : undefined}>
                    {set.reps ? `e1RM ${fmtNum(Math.round(toShown(e1rm(set.weight, set.reps))))}` : set.effort ? `${set.effort}/5` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}

      <div style={{ height: 24 }} />
      <button
        className="btn danger"
        onClick={async () => {
          if (!(await ask('Delete this session permanently? This cannot be undone.', { ok: 'Delete', destructive: true }))) return
          deleteSession(s.id)
          pop()
        }}
      >
        Delete Session
      </button>
    </div>
  )
}
