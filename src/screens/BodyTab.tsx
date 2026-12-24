import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, CalendarDays, ChevronLeft, ChevronRight, Compass } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { BodyMap, Bars5, MiniBody, STATE_COLOR, STATE_LABEL, type MapMode } from '../components/BodyMap'
import { analyzeMuscles, calibration, recoveryProfile, suggestNext, type MuscleState, type MuscleStatus } from '../brain/recovery'
import { addDays, startOfDay } from '../brain/stats'
import { fmtDate, fmtNum } from '../lib/format'
import { useReturn } from '../lib/useReturn'
import type { MuscleId } from '../types'
import { fmtVolume } from '../lib/units'

type Filter = 'all' | Exclude<MuscleState, 'fresh'>

export function useMuscles(at: number): MuscleStatus[] {
  const sessions = useStore((s) => s.sessions)
  // in-progress sets count too, so the map reacts live while you train; but only ticked sets matter, so
  // typing a weight doesn't re-run the model and redraw every figure on each keystroke
  const doneKey = useStore((s) =>
    s.active
      ? s.active.exercises
          .map((e) => e.sets.map((x) => (x.done ? `${x.weight}x${x.reps}x${x.effort ?? ''}${x.tag ?? ''}${x.warmup ? 'w' : ''}` : '')).join())
          .join('|')
      : '',
  )
  const exMap = useExerciseMap()
  const profile = useStore((s) => s.profile)
  const rp = useMemo(() => recoveryProfile(profile), [profile])
  return useMemo(() => {
    const active = useStore.getState().active
    return analyzeMuscles(active ? [...sessions, active] : sessions, exMap, at, rp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, doneKey, exMap, at, rp])
}

function metricText(s: MuscleStatus, mode: MapMode): string {
  if (mode === 'volume') return `${fmtNum(s.weeklySets)} sets / 7d`
  if (mode === 'load') return `${fmtVolume(s.weeklyLoad)} / 7d`
  return `${s.pct}%`
}

export function BodyTab() {
  const routines = useStore((s) => s.routines)
  const exMap = useExerciseMap()
  const push = useNav((s) => s.push)
  const [mode, setMode] = useState<MapMode>('freshness')
  const [filter, setFilter] = useState<Filter>('all')
  const now = useReturn()
  const today = startOfDay(now)
  const [day, setDay] = useState(today)
  const lastToday = useRef(today)
  useEffect(() => {
    const was = lastToday.current
    lastToday.current = today
    if (was !== today) setDay((d) => (d === was ? today : d))
  }, [today])
  const [asc, setAsc] = useState(false)
  // Minute-resolution "now" keeps memo stable while still moving forward on re-render.
  const isToday = day === today
  // end of the current minute, so sets ticked seconds ago are included
  const at = isToday ? Math.ceil(Date.now() / 60000) * 60000 : addDays(day, 1) - 1
  const raw = useMuscles(at)
  const sessions = useStore((s) => s.sessions)
  const cal = calibration(sessions)
  const ready = suggestNext(raw, routines, exMap, cal.calibrated)
  // until calibrated, freshness isn't trustworthy: show every muscle as neutral "Calibrating"
  const calibrating = !cal.calibrated && mode === 'freshness'
  const statuses = useMemo(() => (calibrating ? raw.map((x) => ({ ...x, state: 'fresh' as const, pct: 100 })) : raw), [raw, calibrating])

  const matches = (s: MuscleStatus) => filter === 'all' || s.state === filter || (filter === 'recovered' && s.state === 'fresh')
  const sortKey = (s: MuscleStatus) => (mode === 'volume' ? s.weeklySets : mode === 'load' ? s.weeklyLoad : s.pct)
  const list = statuses.filter(matches).sort((a, b) => (asc ? 1 : -1) * (sortKey(a) - sortKey(b)))

  return (
    <div className="scroll">
      <div className="topbar" />
      <div className="large-title">Body</div>
      <div className="chips">
        {(
          [
            ['freshness', 'Muscle Freshness'],
            ['volume', 'Volume'],
            ['load', 'Muscular Load'],
          ] as const
        ).map(([m, label]) => (
          <button key={m} className={`chip ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>

      <BodyMap statuses={statuses} mode={mode} visible={matches} onPick={(id: MuscleId) => push({ kind: 'muscle', id, at }, 'sheet')} />

      {mode === 'freshness' && (
        <div className="chips" style={{ marginTop: 12 }}>
          {(['all', 'recovered', 'fatigued', 'depleted'] as const).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {f !== 'all' && <span className="dot" style={{ background: STATE_COLOR[f] }} />}
              {f === 'all' ? 'All' : STATE_LABEL[f]}
            </button>
          ))}
        </div>
      )}

      <div className="hstack" style={{ marginTop: 12 }}>
        <button className="gbtn icon glass" style={{ height: 44, width: 44, minWidth: 44 }} aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
          <ChevronLeft size={22} />
        </button>
        <button className="gbtn glass" style={{ flex: 1, height: 44, fontSize: 16 }} onClick={() => setDay(startOfDay(Date.now()))}>
          {isToday ? 'Today, ' : ''}
          {fmtDate(day, { weekday: isToday ? undefined : 'short', day: 'numeric', month: 'long' })}
        </button>
        <button
          className="gbtn icon glass"
          style={{ height: 44, width: 44, minWidth: 44 }}
          aria-label="Pick date"
          onClick={() => push({ kind: 'calendar', onPick: setDay }, 'sheet')}
        >
          <CalendarDays size={20} />
        </button>
        <button
          className="gbtn icon glass"
          style={{ height: 44, width: 44, minWidth: 44, opacity: isToday ? 0.35 : 1 }}
          aria-label="Next day"
          disabled={isToday}
          onClick={() => setDay(addDays(day, 1))}
        >
          <ChevronRight size={22} />
        </button>
      </div>

      <div className="section-title" style={{ marginLeft: 4 }}>
        <span style={{ color: 'var(--text)', fontSize: 17 }}>{filter === 'all' ? 'All Muscles' : STATE_LABEL[filter]}</span>
        <button aria-label="Sort" onClick={() => setAsc(!asc)} className="gbtn icon glass" style={{ height: 38, width: 38, minWidth: 38 }}>
          <ArrowDownUp size={18} />
        </button>
      </div>
      <div className="stack" style={{ gap: 10 }}>
        {list.map((s) => (
          <button
            key={s.id}
            className="card hstack"
            style={{ padding: '10px 16px', width: '100%', textAlign: 'left' }}
            onClick={() => push({ kind: 'muscle', id: s.id, at }, 'sheet')}
          >
            <MiniBody status={s} mode={mode} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b style={{ fontSize: 18 }}>{s.name}</b>
              <div style={{ fontSize: 15, marginTop: 2 }}>
                {mode === 'freshness' ? (
                  <>
                    {calibrating ? (
                      <span className="muted" style={{ fontWeight: 600 }}>
                        Calibrating
                      </span>
                    ) : (
                      <>
                        <span style={{ color: s.state === 'fresh' ? 'var(--good)' : STATE_COLOR[s.state], fontWeight: 600 }}>
                          {s.state === 'fresh' ? 'Recovered' : STATE_LABEL[s.state]}
                        </span>
                        <span className="muted"> · {s.pct}%</span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="muted num">{metricText(s, mode)}</span>
                )}
              </div>
            </div>
            <Bars5 status={s} />
          </button>
        ))}
      </div>

      {ready ? (
        <button
          className="pill-float glass"
          onClick={() => (ready.routineId ? push({ kind: 'routine', id: ready.routineId }) : push({ kind: 'startSession' }, 'half'))}
        >
          <Compass size={20} color="var(--accent-text)" />
          <span className="ellipsis">Ready for {ready.label}</span>
          <span className="muted num">· {ready.score}%</span>
          <ChevronRight size={18} className="chev" />
        </button>
      ) : (
        <div className="pill-float glass">
          <Compass size={20} color="var(--text-2)" />
          Learning your body
          <span className="muted num">
            · {cal.done}/{cal.needed} workouts
          </span>
        </div>
      )}
    </div>
  )
}
