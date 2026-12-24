import { useShallow } from 'zustand/react/shallow'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Compass, Dumbbell, Flame, Share } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Row, Segmented } from '../components/ui'
import { Bars, Sparkline } from '../components/Charts'
import { useMuscles } from './BodyTab'
import { calibration, suggestNext } from '../brain/recovery'
import { METRIC_LABEL, addDays, metricValue, series, sessionsOnDay, startOfDay, startOfWeek, summarize, weeklyStreak, type Metric } from '../brain/stats'
import { fmtDate, fmtDuration, fmtNum, fmtRest, fmtTime, plural } from '../lib/format'
import { haptic } from '../lib/haptics'
import { useReturn } from '../lib/useReturn'
import { TILE } from '../theme'
import { topLifts } from '../brain/progress'
import { FIRE } from '../components/LiveFlame'
import { CountUp } from '../components/CountUp'
import { fmtVolume, toShown, weightUnit } from '../lib/units'

function dayTitle(day: number): string {
  const today = startOfDay(Date.now())
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  return fmtDate(day, { weekday: 'long' })
}

/** Activity-style progress ring. */
/** Thin segmented goal ring: one arc per workout in the weekly goal, done ones lit with a soft glow. */
function Ring({ done, goal, size = 84, stroke = 5, children }: { done: number; goal: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2 - 2
  const c = 2 * Math.PI * r
  const gap = goal > 1 ? 7 : 0
  const seg = c / goal - gap
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}>
        {Array.from({ length: goal }, (_, i) => (
          <circle
            key={i}
            className={i < done ? 'ring-seg on' : 'ring-seg'}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(seg, 0.1)} ${c}`}
            strokeDashoffset={-(i * (seg + gap)) - gap / 2}
            style={{ animationDelay: `${i * 90}ms` }}
          />
        ))}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</div>
    </div>
  )
}

const WEEKS = 52

/** Swipeable week strip: native smooth scroll with one-week snapping, past year of weeks. */
function WeekStrip({ day, today, trained, onPick }: { day: number; today: number; trained: Set<number>; onPick: (d: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  const weeks = useMemo(() => Array.from({ length: WEEKS }, (_, i) => addDays(startOfWeek(today), -7 * (WEEKS - 1 - i))), [today])

  // keep the selected day's week in view (instant on first paint, smooth afterwards)
  const align = (smooth: boolean) => {
    const el = ref.current
    const idx = weeks.indexOf(startOfWeek(day))
    if (!el || idx < 0 || !el.clientWidth) return false // hidden tab: no width yet
    // use the page's own offset: page zoom makes width-based maths drift
    const left = (el.children[idx] as HTMLElement).offsetLeft
    if (Math.abs(el.scrollLeft - left) > 2) el.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' })
    return true
  }
  useEffect(() => {
    if (align(!first.current)) first.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, weeks])
  // tab shown / rotated: snap straight to the selected week, no animation
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => align(false) && (first.current = false))
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, weeks])

  return (
    <div className="week-scroller" ref={ref}>
      {weeks.map((ws) => (
        <div key={ws} className="week-page">
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(ws, i)
            const future = d > today
            return (
              <button
                key={d}
                className={`wd ${d === day ? 'sel' : ''} ${future ? 'future' : ''}`}
                disabled={future}
                onClick={() => {
                  haptic()
                  onPick(d)
                }}
              >
                <span className="wd-l">{'SMTWTFS'[i]}</span>
                <span className="wd-n num">{new Date(d).getDate()}</span>
                <i style={{ opacity: trained.has(d) ? 1 : 0 }} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

export function TodayTab() {
  const { sessions, profile, routines } = useStore(useShallow((s) => ({ sessions: s.sessions, profile: s.profile, routines: s.routines })))
  const exMap = useExerciseMap()
  const push = useNav((s) => s.push)
  const setTab = useNav((s) => s.setTab)
  const now = useReturn()
  const today = startOfDay(now)
  const [day, setDay] = useState(today)
  // the app was left open overnight: move on to the new day, unless you were looking at another one
  const lastToday = useRef(today)
  useEffect(() => {
    const was = lastToday.current
    lastToday.current = today
    if (was !== today) setDay((d) => (d === was ? today : d))
  }, [today])
  const daySessions = sessionsOnDay(sessions, day)
  const sum = summarize(daySessions)
  const trainedDays = useMemo(() => new Set(sessions.map((x) => startOfDay(x.startedAt))), [sessions])
  const streak = weeklyStreak(sessions, profile.weeklyGoal, Date.now())
  const statuses = useMuscles(Math.ceil(now / 60000) * 60000)
  const cal = calibration(sessions)
  const ready = suggestNext(statuses, routines, exMap, cal.calibrated)
  const weeklyVol = useMemo(() => series(sessions, 'volume', 8, 'week', now), [sessions, now])
  const left = streak.goal - streak.thisWeek
  const lifts = useMemo(() => topLifts(sessions, Date.now()), [sessions])

  const share = () => push({ kind: 'share', what: { type: 'day', day, title: fmtDate(day, { weekday: 'long' }) } }, 'sheet')

  const big: Array<[Metric, string, number, string]> = [
    ['sets', 'Sets', sum.sets, TILE.red],
    ['reps', 'Reps', sum.reps, TILE.orange],
    ['volume', 'Volume', toShown(sum.volume), TILE.blue],
  ]

  return (
    <div className="scroll">
      <div className="topbar" style={{ alignItems: 'flex-end', marginTop: 6 }}>
        <div style={{ flex: 1, paddingLeft: 4 }}>
          <div className="tiny" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
            {fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <div className="large-title" style={{ margin: 0 }}>
            {dayTitle(day)}
          </div>
        </div>
        <div className="glass hstack" style={{ borderRadius: 999, padding: '0 4px', height: 48, gap: 0 }}>
          <button className="gbtn icon" aria-label="Calendar" onClick={() => push({ kind: 'calendar', onPick: setDay }, 'sheet')}>
            <CalendarDays size={21} />
          </button>
          <button className="gbtn icon" aria-label="Share day" onClick={share}>
            <Share size={20} />
          </button>
        </div>
      </div>

      <WeekStrip day={day} today={today} trained={trainedDays} onPick={setDay} />

      <button className="card hstack" style={{ width: '100%', textAlign: 'left', gap: 18 }} onClick={() => push({ kind: 'streak' }, 'sheet')}>
        <Ring done={Math.min(streak.thisWeek, streak.goal)} goal={streak.goal}>
          <div style={{ textAlign: 'center', lineHeight: 1 }}>
            <b className="num" style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em' }}>
              {streak.thisWeek}
            </b>
            <div className="tiny num" style={{ marginTop: 2 }}>
              of {streak.goal}
            </div>
          </div>
        </Ring>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tiny" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
            This week
          </div>
          <b style={{ fontSize: 19, display: 'block', margin: '3px 0 8px', letterSpacing: '-0.01em' }}>
            {left <= 0 ? 'Goal reached' : `${plural(left, 'workout')} to go`}
          </b>
          <div className="week-pips">
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(startOfWeek(Date.now()), i)
              const trainedDay = sessionsOnDay(sessions, d).length > 0
              return (
                <span key={i} className={`pip ${trainedDay ? 'on' : ''} ${d === today ? 'today' : ''}`}>
                  {'SMTWTFS'[i]}
                </span>
              )
            })}
          </div>
        </div>
        <span className="streak-chip num">
          <Flame size={16} color={streak.current ? FIRE : undefined} /> {streak.current}
        </span>
      </button>

      <div className="card" style={{ marginTop: 12 }}>
        {daySessions.length ? (
          <>
            <div className="hstack" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {daySessions.map((s) => (
                <button key={s.id} className="tag accent" style={{ fontSize: 13, padding: '5px 10px' }} onClick={() => push({ kind: 'session', id: s.id })}>
                  {s.name}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {big.map(([metric, label, value, color]) => (
                <button key={label} className="stat" onClick={() => push({ kind: 'metric', metric })}>
                  <div className="tiny" style={{ color, fontWeight: 600 }}>
                    {label}
                  </div>
                  <div className="num" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>
                    <CountUp value={value} ms={600} />
                    {metric === 'volume' && <small style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-2)' }}> {weightUnit()}</small>}
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '8px 0 2px' }}>
            <Dumbbell size={28} color="var(--text-3)" className={day === today ? 'lifting' : ''} />
            <b style={{ display: 'block', fontSize: 18, margin: '8px 0 4px' }}>{day === today ? 'No workout yet' : 'Rest day'}</b>
            <div className="tiny">{day === today ? 'Pick a workout from Sets to get going.' : 'Nothing logged this day.'}</div>
            {day === today && (
              <button className="btn" style={{ height: 44, marginTop: 14 }} onClick={() => setTab('sets')}>
                Choose workout
              </button>
            )}
          </div>
        )}
      </div>

      {daySessions.length > 0 && (
        <div className="group" style={{ marginTop: 12 }}>
          <Row className="plain" label="Exercises" value={sum.exercises} chevron onClick={() => push({ kind: 'metric', metric: 'exercises' })} />
          <Row className="plain" label="Duration" value={fmtDuration(sum.durationMs)} chevron onClick={() => push({ kind: 'metric', metric: 'duration' })} />
          <Row className="plain" label="Avg rest" value={fmtRest(sum.avgRestMs)} chevron onClick={() => push({ kind: 'metric', metric: 'rest' })} />
          <Row className="plain" label="Started" value={fmtTime(Math.min(...daySessions.map((s) => s.startedAt)))} />
        </div>
      )}

      <div className="section-title">Overview</div>
      <div className="grid2">
        <button className="card" style={{ textAlign: 'left', paddingBottom: 10 }} onClick={() => push({ kind: 'metric', metric: 'volume' })}>
          <div className="tiny">Volume this week</div>
          <div className="num" style={{ fontSize: 22, fontWeight: 700, margin: '2px 0 4px' }}>
            <CountUp value={toShown(weeklyVol[7].value)} /> <small className="tiny">{weightUnit()}</small>
          </div>
          <Sparkline points={weeklyVol.map((p) => p.value)} height={44} />
        </button>
        {ready ? (
          <button
            className="card"
            style={{ textAlign: 'left' }}
            onClick={() => (ready.routineId ? push({ kind: 'routine', id: ready.routineId }) : setTab('body'))}
          >
            <span className="tile" style={{ background: TILE.green }}>
              <Compass />
            </span>
            <div className="tiny" style={{ marginTop: 12 }}>
              Ready for
            </div>
            <b className="ellipsis" style={{ display: 'block', fontSize: 18 }}>
              {ready.label}
            </b>
            <div className="tiny num" style={{ color: 'var(--good)' }}>
              {ready.score}% recovered
            </div>
          </button>
        ) : (
          <button className="card" style={{ textAlign: 'left' }} onClick={() => setTab('body')}>
            <span className="tile" style={{ background: TILE.gray }}>
              <Compass />
            </span>
            <div className="tiny" style={{ marginTop: 12 }}>
              Calibrating
            </div>
            <b style={{ display: 'block', fontSize: 18 }}>
              {cal.done}/{cal.needed} workouts
            </b>
            <div className="tiny">Suggestions unlock after {cal.needed}</div>
          </button>
        )}
      </div>

      {lifts.length > 0 && (
        <>
          <div className="section-title">Your lifts</div>
          <div className="group lifts">
            {lifts.map((l) => {
              const e = exMap[l.exerciseId]
              const up = l.change >= 0.005
              const down = l.change <= -0.005
              return (
                <button key={l.exerciseId} className="row lift-row" onClick={() => push({ kind: 'exercise', id: l.exerciseId, pane: 'chart' })}>
                  <span className="label">
                    <b className="ellipsis">{e?.name ?? 'Exercise'}</b>
                    <small className="num">
                      {l.metric === 'e1rm' ? `${fmtNum(Math.round(toShown(l.latest)))} ${weightUnit()} 1RM` : `${l.latest} reps`}
                      {(up || down) && (
                        <span className={`prog-delta ${up ? 'up' : 'down'}`}>
                          {up ? '+' : ''}
                          {Math.round(l.change * 100)}%
                        </span>
                      )}
                    </small>
                  </span>
                  <span className="lift-spark">
                    <Sparkline points={l.points.map((p) => p.v)} height={34} fit />
                  </span>
                  <ChevronRight size={18} color="var(--text-3)" />
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export function MetricDetail({ metric }: { metric: Metric }) {
  const sessions = useStore((s) => s.sessions)
  const [unit, setUnit] = useState<'week' | 'day'>('week')
  const data = useMemo(() => series(sessions, metric, unit === 'week' ? 8 : 14, unit, Date.now()), [sessions, metric, unit])
  const fmt = (v: number) =>
    metric === 'volume'
      ? fmtVolume(Math.round(v))
      : metric === 'duration'
        ? fmtDuration(v * 60000)
        : metric === 'rest'
          ? fmtRest(v * 1000)
          : fmtNum(Math.round(v))
  const nonZero = data.filter((d) => d.value > 0)
  const avg = nonZero.length ? nonZero.reduce((a, d) => a + d.value, 0) / nonZero.length : 0
  const all = summarize(sessions)

  return (
    <div className="scroll">
      <NavHeader title={METRIC_LABEL[metric]} />
      <Segmented
        value={unit}
        onChange={setUnit}
        options={[
          ['week', 'Weekly'],
          ['day', 'Daily'],
        ]}
      />
      <div className="card" style={{ marginTop: 14 }}>
        <div className="tiny">{unit === 'week' ? 'This week' : 'Today'}</div>
        <div className="bigstat num" style={{ fontSize: 40, margin: '4px 0 2px' }}>
          {fmt(data[data.length - 1].value)}
        </div>
        <div className="tiny">
          Avg {fmt(avg)} per active {unit}
        </div>
        <div style={{ height: 18 }} />
        <Bars data={data} label={(p) => (unit === 'week' ? fmtDate(p.start, { day: 'numeric', month: 'numeric' }) : 'SMTWTFS'[new Date(p.start).getDay()])} />
      </div>
      <div className="section-title">All time</div>
      <div className="card">
        <div className="bigstat num" style={{ fontSize: 32 }}>
          {fmt(metricValue(all, metric))}
        </div>
        <div className="tiny">across {plural(sessions.length, 'session')}</div>
      </div>
    </div>
  )
}

/**
 * Apple Fitness-style day ring: a faint track with a rounded arc that fills with that day's work
 * (a full ring at 20 finished sets), drawn in on open.
 */
function DayRing({ sets, delay }: { sets: number; delay: number }) {
  const r = 19
  const c = 2 * Math.PI * r
  const fill = Math.max(0.12, Math.min(1, sets / 20))
  return (
    <svg className="day-ring" viewBox="0 0 44 44" aria-hidden>
      <circle cx="22" cy="22" r={r} className="track" />
      <circle
        cx="22"
        cy="22"
        r={r}
        className="arc"
        strokeDasharray={c}
        style={{ ['--off' as string]: c * (1 - fill), ['--c' as string]: c, animationDelay: `${delay}ms` }}
      />
    </svg>
  )
}

export function CalendarSheet({ onPick }: { onPick: (day: number) => void }) {
  const sessions = useStore((s) => s.sessions)
  const pop = useNav((s) => s.pop)
  const today = startOfDay(Date.now())
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  })
  const m = new Date(month)
  const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const lead = m.getDay()
  const trained = new Set(sessions.map((s) => startOfDay(s.startedAt)))
  // finished sets per day, for how bright that day's ring glows
  const setsOn = new Map<number, number>()
  for (const s of sessions) {
    const d = startOfDay(s.startedAt)
    setsOn.set(d, (setsOn.get(d) ?? 0) + s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0))
  }
  const count = [...trained].filter((d) => new Date(d).getMonth() === m.getMonth() && new Date(d).getFullYear() === m.getFullYear()).length
  const shift = (n: number) => setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime())

  return (
    <div className="scroll">
      <NavHeader title="Calendar" />
      <div className="hstack" style={{ justifyContent: 'space-between', margin: '6px 4px 16px' }}>
        <button className="gbtn icon glass" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ textAlign: 'center' }}>
          <b style={{ fontSize: 20 }}>{m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
          <div className="tiny">{plural(count, 'workout day')}</div>
        </div>
        <button className="gbtn icon glass" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight size={22} />
        </button>
      </div>
      <div className="cal">
        {'SMTWTFS'.split('').map((d, i) => (
          <div key={i} className="h">
            {d}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: daysIn }, (_, i) => {
          const d = new Date(m.getFullYear(), m.getMonth(), i + 1).getTime()
          return (
            <button
              key={d}
              className={`num ${trained.has(d) ? 'has' : ''} ${d === today ? 'today' : ''}`}
              aria-label={trained.has(d) ? `${i + 1}, workout, ${setsOn.get(d) ?? 0} sets` : undefined}
              disabled={d > today}
              onClick={() => {
                onPick(d)
                pop()
              }}
            >
              <span>{i + 1}</span>
              {trained.has(d) && <DayRing sets={setsOn.get(d) ?? 0} delay={i * 18} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
