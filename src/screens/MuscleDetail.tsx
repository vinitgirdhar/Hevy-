import { useMemo } from 'react'
import { ChevronDown } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader } from '../components/ui'
import { ExerciseThumb, STATE_LABEL, cssVar, freshColor } from '../components/BodyMap'
import { analyzeMuscles, calibration, DAY, halfLifeScale, HOUR, recoveryProfile } from '../brain/recovery'
import { MUSCLES } from '../brain/muscles'
import { startOfDay } from '../brain/stats'
import { ago, fmtNum, fmtSet } from '../lib/format'
import { EXERCISE_IMAGES } from '../data/exerciseImages'
import { STAPLE_IDS } from '../data/exercises'
import { fmtVolume } from '../lib/units'
import { useMuscles } from './BodyTab'
import { RegionFigure } from '../components/RegionFigure'
import { exercisesFor, regionShares } from '../brain/regions'
import type { MuscleId, Session, SetEntry } from '../types'

const TARGET: [number, number] = [10, 20] // hard sets a week that grow most people
const SPAN_H = 72 // the curve shows 3 days back and 3 days ahead
const STEP_H = 4

/** Big freshness gauge: the arc fills to the %, the muscle itself sits in the middle. */
function RecoveryRing({ pct, color, children }: { pct: number; color: string; children: React.ReactNode }) {
  const r = 84
  const c = 2 * Math.PI * r
  return (
    <div className="md-ring">
      <svg viewBox="0 0 200 200" width="200" height="200" aria-hidden>
        <circle cx="100" cy="100" r={r} className="md-ring-track" />
        <circle
          cx="100"
          cy="100"
          r={r}
          className="md-ring-bar"
          stroke={color}
          strokeDasharray={c}
          style={{ ['--c' as string]: c, ['--off' as string]: c * (1 - pct / 100) }}
        />
      </svg>
      <div className="md-ring-in">{children}</div>
    </div>
  )
}

/** Freshness from 3 days ago to 3 days ahead by the recovery model, with "now" and the ready line. */
function RecoveryCurve({ points, color }: { points: Array<{ h: number; pct: number }>; color: string }) {
  const W = 320
  const H = 120
  const x = (h: number) => ((h + SPAN_H) / (2 * SPAN_H)) * W
  const y = (p: number) => H - (p / 100) * (H - 8) - 4
  const path = (ps: typeof points) => ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.h).toFixed(1)},${y(p.pct).toFixed(1)}`).join('')
  const line = path(points)
  const area = `${line}L${W},${H}L0,${H}Z`
  const past = path(points.filter((p) => p.h <= 0))
  const future = path(points.filter((p) => p.h >= 0))
  const now = points.find((p) => p.h === 0)
  return (
    <svg className="md-curve" viewBox={`0 0 ${W} ${H + 18}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="md-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={y(80)} y2={y(80)} className="md-ready-line" />
      <text x="2" y={y(80) - 5} className="md-axis">
        Ready
      </text>
      <path d={area} fill="url(#md-fill)" className="md-area" />
      {/* what happened: solid; the forecast from now on: dashed */}
      <path d={past} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="md-line" />
      <path d={future} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="5 6" className="md-future" />
      <line x1={x(0)} x2={x(0)} y1="0" y2={H} className="md-now-line" />
      {now && <circle cx={x(0)} cy={y(now.pct)} r="5.5" fill={color} className="md-now-dot" />}
      {[-72, -48, -24, 0, 24, 48, 72].map((h) => (
        <text key={h} x={Math.min(W - 10, Math.max(10, x(h)))} y={H + 14} textAnchor="middle" className="md-axis">
          {h === 0 ? 'now' : `${h > 0 ? '+' : ''}${h / 24}d`}
        </text>
      ))}
    </svg>
  )
}

/** Hard sets for one muscle per day over the last week (helpers count half). */
function setsByDay(sessions: Session[], ex: ReturnType<typeof useExerciseMap>, id: MuscleId, at: number) {
  const days = Array.from({ length: 7 }, (_, i) => ({ start: startOfDay(at) - (6 - i) * DAY, sets: 0 }))
  for (const s of sessions)
    for (const e of s.exercises) {
      const x = ex[e.exerciseId]
      const w = x?.primary.includes(id) ? 1 : x?.secondary.includes(id) ? 0.5 : 0
      if (!w) continue
      for (const set of e.sets) {
        if (!set.done || set.warmup) continue
        const t = set.completedAt ?? s.startedAt
        const d = days.find((d) => t >= d.start && t < d.start + DAY)
        if (d) d.sets += w
      }
    }
  return days
}

/** One muscle: how recovered, when it's ready, how much it's had this week and what to train it with. */
export function MuscleDetail({ id, at }: { id: MuscleId; at: number }) {
  const statuses = useMuscles(at)
  const s = statuses.find((x) => x.id === id)!
  const exercises = useStore((st) => st.exercises)
  const sessions = useStore((st) => st.sessions)
  const active = useStore((st) => st.active)
  const exMap = useExerciseMap()
  const push = useNav((n) => n.push)
  const { halfLife, capacity } = MUSCLES[id]
  const cal = calibration(sessions)
  const color = !cal.calibrated ? 'var(--text-3)' : s.state === 'fresh' ? 'var(--good)' : freshColor(s.pct)
  const all = useMemo(() => (active ? [...sessions, active] : sessions), [sessions, active])

  const profile = useStore((st) => st.profile)
  const rp = useMemo(() => recoveryProfile(profile), [profile])
  // same model as the Body tab, sampled every few hours around now
  const curve = useMemo(() => {
    const pts: Array<{ h: number; pct: number }> = []
    for (let h = -SPAN_H; h <= SPAN_H; h += STEP_H) {
      const t = at + h * HOUR
      const m = analyzeMuscles(
        all.filter((x) => x.startedAt <= t),
        exMap,
        t,
        rp,
      ).find((x) => x.id === id)
      pts.push({ h, pct: m?.pct ?? 100 })
    }
    return pts
  }, [all, exMap, id, at, rp])
  const days = useMemo(() => setsByDay(all, exMap, id, at), [all, exMap, id, at])
  const maxDay = Math.max(1, ...days.map((d) => d.sets))
  const readyAt = at + s.readyInH * HOUR
  const week = s.weeklySets
  const scale = TARGET[1] * 1.25
  // your latest top set per exercise that trains this muscle
  const lastDone = useMemo(() => {
    const m = new Map<string, { set: SetEntry; t: number }>()
    for (const x of all)
      for (const e of x.exercises) {
        if (!exMap[e.exerciseId]?.primary.includes(id)) continue
        const done = e.sets.filter((y) => y.done && !y.warmup)
        if (!done.length || (m.get(e.exerciseId)?.t ?? 0) > x.startedAt) continue
        const top = done.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a))
        m.set(e.exerciseId, { set: top, t: x.startedAt })
      }
    return m
  }, [all, exMap, id])
  // the ones you do first (most recent on top), then the main lifts for it
  const trains = exercises.filter((e) => e.primary.includes(id))
  // which part of the muscle your work lands on; the weakest one gets a nudge when it's clearly behind
  const regions = useMemo(() => regionShares(id, all, exMap, at), [id, all, exMap, at])
  const total = regions?.reduce((a, r) => a + r.sets, 0) ?? 0
  const lowest = regions?.reduce((a, b) => (b.share < a.share ? b : a))
  const weak = regions && lowest && total >= 6 && lowest.share < 0.6 / regions.length ? lowest : undefined
  const fixes = weak ? exercisesFor(id, weak.id, exercises, STAPLE_IDS).slice(0, 3) : []
  const accent = cssVar('--accent')
  const suggestions = [
    ...trains.filter((e) => lastDone.has(e.id)).sort((a, b) => lastDone.get(b.id)!.t - lastDone.get(a.id)!.t),
    ...trains.filter((e) => !lastDone.has(e.id) && STAPLE_IDS.has(e.id)),
  ].slice(0, 6)

  return (
    <div className="scroll md">
      <NavHeader title={s.name} />

      <div className="card md-hero">
        <RecoveryRing pct={cal.calibrated ? s.pct : (cal.done / cal.needed) * 100} color={color}>
          <b className="md-pct num" style={{ color }}>
            {cal.calibrated ? `${s.pct}%` : `${cal.done}/${cal.needed}`}
          </b>
        </RecoveryRing>
        <span className="md-state" style={{ color }}>
          {!cal.calibrated ? 'Calibrating' : s.state === 'fresh' ? 'Fully recovered' : STATE_LABEL[s.state]}
        </span>
        <span className="md-ready">
          {!cal.calibrated
            ? `Recovery shows after ${cal.needed} logged workouts`
            : s.readyInH > 0
              ? `Ready to train hard ${s.readyInH < 20 ? `in ~${s.readyInH}h` : new Date(readyAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric' })}`
              : 'Ready to train now'}
        </span>
      </div>

      {cal.calibrated && (
        <>
          <div className="section-title">Recovery</div>
          <div className="card md-card">
            <RecoveryCurve points={curve} color={color} />
          </div>
        </>
      )}

      <div className="md-tiles">
        <div className="card md-tile">
          <b className="num">{s.lastTrained ? ago(s.lastTrained, at) : '—'}</b>
          <span className="tiny">Last trained</span>
        </div>
        <div className="card md-tile">
          <b className="num">{fmtNum(Math.round(week))}</b>
          <span className="tiny">Sets this week</span>
        </div>
        <div className="card md-tile">
          <b className="num">{s.weeklyLoad ? fmtVolume(s.weeklyLoad) : '—'}</b>
          <span className="tiny">Load</span>
        </div>
      </div>

      <div className="section-title">This week</div>
      <div className="card md-card">
        <div className="md-days">
          {days.map((d, i) => (
            <div key={d.start} className="md-day">
              <span className="md-day-n num">{d.sets ? fmtNum(Math.round(d.sets * 2) / 2) : ''}</span>
              <span className="md-day-bar">
                <i style={{ ['--h' as string]: d.sets / maxDay, animationDelay: `${i * 50}ms` }} className={d.sets ? '' : 'none'} />
              </span>
              <span className="tiny">{new Date(d.start).toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
            </div>
          ))}
        </div>
        <div className="md-target">
          <div className="md-target-track">
            <span className="md-band" style={{ left: `${(TARGET[0] / scale) * 100}%`, width: `${((TARGET[1] - TARGET[0]) / scale) * 100}%` }} />
            <i style={{ ['--w' as string]: Math.min(1, week / scale) }} />
          </div>
          <span className={`tiny num ${week >= TARGET[0] ? 'md-hit' : ''}`}>
            {fmtNum(Math.round(week))} of {TARGET[0]}–{TARGET[1]} sets
          </span>
        </div>
      </div>

      {regions && regions.some((r) => r.sets > 0) && (
        <>
          <div className="section-title">Which part you train</div>
          <div className="card rg-card">
            <div className="rg-top">
              <RegionFigure muscle={id} shares={regions} color={accent} />
              <div className="rg-list">
                {regions.map((r, i) => (
                  <div key={r.id} className={`rg-row ${r.id === weak?.id ? 'weak' : ''}`}>
                    <span className="rg-name">{r.name}</span>
                    <span className="rg-bar">
                      <i style={{ ['--w' as string]: r.share, animationDelay: `${150 + i * 80}ms` }} />
                    </span>
                    <b className="num">{Math.round(r.share * 100)}%</b>
                  </div>
                ))}
                <span className="tiny">Last 4 weeks</span>
              </div>
            </div>
            {weak && fixes.length > 0 && (
              <div className="rg-tip">
                <p>
                  <b>{weak.name}</b> {/s$/.test(weak.name) ? 'get' : 'gets'} only {Math.round(weak.share * 100)}% of your {s.name.toLowerCase()} work. Add one
                  of these:
                </p>
                <div className="rg-fixes">
                  {fixes.map((e) => (
                    <button key={e.id} className="chip" onClick={() => push({ kind: 'exercise', id: e.id })}>
                      {e.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <div className="section-title">Train {s.name}</div>
      {/* every row here trains this muscle, so show what tells them apart: the movement and your last go at it */}
      <div className="group pick-list md-ex">
        {suggestions.map((e) => {
          const l = lastDone.get(e.id)
          return (
            <button key={e.id} className="ex-row" onClick={() => push({ kind: 'exercise', id: e.id })}>
              {EXERCISE_IMAGES.has(e.id) ? (
                <img className="md-ex-photo" src={`/ex/${e.id}-0.webp`} alt="" loading="lazy" decoding="async" />
              ) : (
                <ExerciseThumb exercise={e} />
              )}
              <span className="label">
                <b className="ellipsis">{e.name}</b>
                <small className="ellipsis">{l ? `Last: ${fmtSet(l.set)} · ${ago(l.t, at)}` : 'Not done yet'}</small>
              </span>
            </button>
          )
        })}
      </div>

      <details className="md-how">
        <summary>
          How this is calculated <ChevronDown size={16} />
        </summary>
        <p className="tiny">
          Each working set adds fatigue scaled by how close it was to your best (est. 1RM): primary movers take the full load, helpers half. For{' '}
          {s.name.toLowerCase()} that fatigue halves about every <b>{Math.round(halfLife * halfLifeScale(rp))}h</b> for you, and roughly <b>{capacity}</b> hard
          sets fully drain it. Warm-ups don't count.
        </p>
        <p className="tiny">Based on sports-science research, it also counts:</p>
        <ul className="md-factors tiny">
          <li>Sets to failure and drop sets: about a day more to recover.</li>
          <li>Lifts that stretch the muscle under load (RDLs, lunges, flyes): more muscle damage.</li>
          <li>An exercise you haven't done in 4+ weeks: hits harder the first time back.</li>
          <li>Your workout rating, from Easy to Gandfaad.</li>
          <li>Your age, sex and training experience, from your profile.</li>
        </ul>
        <p className="tiny">Sleep, stress and food matter too, but the app can't see them, so on a rough night give yourself extra time.</p>
      </details>
    </div>
  )
}
