import { useMemo } from 'react'
import { Clock, Share, Timer, Trophy, Zap } from 'lucide-react'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader } from '../components/ui'
import { ask } from '../components/Confirm'
import { sessionPRs, summarize } from '../brain/stats'
import { e1rm } from '../brain/recovery'
import { load } from '../brain/bodyweight'
import { WEEKLY_TARGET, workoutRecap, type RecapRing } from '../brain/recap'
import { fmtDate, fmtDuration, fmtNum, fmtRest, fmtSet, fmtTime } from '../lib/format'
import { fmtVolume, toShown, weightUnit } from '../lib/units'
import { TILE } from '../theme'
import type { Session } from '../types'

/**
 * The workout's rhythm: one bar per set in the order you did them, grouped by exercise, taller = more work
 * (weight × reps, body weight included). Every workout draws its own shape. The top set carries a dot.
 */
function Rhythm({ s, topSetId }: { s: Session; topSetId?: string }) {
  const groups = s.exercises
    .map((e) => e.sets.filter((x) => x.done).map((x) => ({ id: x.id, work: load(x) > 0 ? load(x) * x.reps : x.reps, warm: !!x.warmup })))
    .filter((g) => g.length)
  const max = Math.max(1, ...groups.flat().map((x) => x.work))
  let n = 0
  return (
    <div className="rhythm" aria-hidden>
      {groups.map((g, gi) => (
        <div key={gi} className="rhythm-group">
          {g.map((x) => (
            <span
              key={x.id}
              className={`rhythm-bar ${x.warm ? 'warm' : ''} ${x.id === topSetId ? 'top' : ''}`}
              style={{ ['--h' as string]: Math.max(0.08, x.work / max), animationDelay: `${120 + n++ * 22}ms` }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

function Delta({ r }: { r: RecapRing }) {
  if (r.ratio === null) return <span className="recap-delta first">First time</span>
  const d = Math.round((r.ratio - 1) * 100)
  return (
    <span className={`recap-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d === 0 ? 'Same as last' : `${d > 0 ? '↑' : '↓'} ${Math.abs(d)}% vs last`}</span>
  )
}

/** "Ready now" / "Ready in 9h" / "Ready Thu": when a muscle is fresh enough to train hard again */
function readyLabel(at: number): string {
  const h = (at - Date.now()) / 36e5
  if (h <= 0) return 'Ready now'
  if (h < 20) return `Ready in ${Math.ceil(h)}h`
  return `Ready ${new Date(at).toLocaleDateString('en-US', { weekday: 'short' })}`
}

/** The workout summary: what you did, how it compares, what it worked and your best moments. */
export function SessionDetail({ id }: { id: string }) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id))
  const all = useStore((st) => st.sessions)
  const deleteSession = useStore((st) => st.deleteSession)
  const exMap = useExerciseMap()
  const { pop, push } = useNav()
  const recap = useMemo(() => (s ? workoutRecap(s, all, exMap) : null), [s, all, exMap])
  if (!s || !recap) return <NavHeader title="Session" />
  const sum = summarize([s])
  const prs = sessionPRs(s, all)
  const est = (set: { weight: number; reps: number; bw?: number }) => (set.reps ? e1rm(load(set), set.reps) : 0)

  return (
    <div className="scroll recap">
      <NavHeader
        title=""
        right={
          <button className="gbtn glass" onClick={() => push({ kind: 'shareWorkout', id: s.id }, 'sheet')}>
            <Share size={19} /> Share
          </button>
        }
      />
      <p className="recap-date">
        {fmtDate(s.startedAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {fmtTime(s.startedAt)}
      </p>
      <div className="large-title" style={{ marginBottom: 14 }}>
        {s.name}
      </div>

      {/* hero: total work, how it compares, and the rhythm of every set */}
      <div className="card recap-hero">
        <div className="recap-hero-top">
          <div>
            <span className="recap-k">Total volume</span>
            <b className="recap-big num">{fmtVolume(recap.volume.value)}</b>
          </div>
          <Delta r={recap.volume} />
        </div>
        <Rhythm s={s} topSetId={recap.best?.set.id} />
        <div className="recap-hero-foot">
          <div>
            <b className="num">{recap.sets.value}</b>
            <span>sets</span>
            <Delta r={recap.sets} />
          </div>
          <div>
            <b className="num">{recap.reps.value}</b>
            <span>reps</span>
            <Delta r={recap.reps} />
          </div>
          <div>
            <b className="num">{s.exercises.filter((e) => e.sets.some((x) => x.done)).length}</b>
            <span>exercises</span>
          </div>
        </div>
      </div>
      <p className="recap-nth tiny">{recap.nth === 1 ? `Your first ${s.name} workout` : `${s.name} workout #${recap.nth}`}</p>

      <div className="recap-tiles">
        <div className="card recap-tile">
          <Clock size={18} color={TILE.green} />
          <b className="num">{fmtDuration(sum.durationMs)}</b>
          <span className="tiny">Duration</span>
        </div>
        <div className="card recap-tile">
          <Timer size={18} color={TILE.cyan} />
          <b className="num">{fmtRest(sum.avgRestMs)}</b>
          <span className="tiny">Avg rest</span>
        </div>
        <div className="card recap-tile">
          <Trophy size={18} color={TILE.yellow} />
          <b className="num">{prs.length}</b>
          <span className="tiny">{prs.length === 1 ? 'Record' : 'Records'}</span>
        </div>
      </div>

      {recap.best && recap.best.e1rm > 0 && (
        <button className="card recap-best" onClick={() => push({ kind: 'exercise', id: recap.best!.exerciseId })}>
          <span className="recap-best-ic">
            <Zap size={18} strokeWidth={2.4} />
          </span>
          <span className="recap-best-txt">
            <span className="recap-k">Top set</span>
            <b className="ellipsis">{exMap[recap.best.exerciseId]?.name ?? 'Exercise'}</b>
            <span className="tiny num">{fmtSet(recap.best.set)}</span>
          </span>
          <span className="recap-best-num">
            <b className="num">{fmtNum(Math.round(toShown(recap.best.e1rm)))}</b>
            <span className="tiny">{weightUnit()} est. 1RM</span>
          </span>
        </button>
      )}

      {recap.muscles.length > 0 && (
        <>
          <div className="section-title">Muscles worked</div>
          <div className="card recap-muscles">
            {recap.muscles.map((m, i) => {
              const week = m.weekBefore + m.today
              const scale = Math.max(WEEKLY_TARGET * 1.6, week) // room past the goal line so it reads as a goal
              return (
                <div key={m.id} className="mus-row" style={{ animationDelay: `${120 + i * 60}ms` }}>
                  <div className="mus-top">
                    <b>{m.name}</b>
                    <span className="tiny num">+{Math.round(m.today)} today</span>
                    <span className={`mus-ready ${m.readyAt <= Date.now() ? 'now' : ''}`}>{readyLabel(m.readyAt)}</span>
                  </div>
                  <div className="mus-track">
                    <i className="mus-before" style={{ ['--w' as string]: m.weekBefore / scale }} />
                    <i className="mus-today" style={{ ['--x' as string]: m.weekBefore / scale, ['--w' as string]: m.today / scale }} />
                    <span className="mus-goal" style={{ left: `${(WEEKLY_TARGET / scale) * 100}%` }} />
                  </div>
                  <span className={`mus-count num ${week >= WEEKLY_TARGET ? 'hit' : ''}`}>
                    {Math.round(week)}/{WEEKLY_TARGET}
                  </span>
                </div>
              )
            })}
            <p className="mus-key tiny">
              <i className="k-before" /> Earlier this week <i className="k-today" /> Today <i className="k-goal" /> {WEEKLY_TARGET} sets a week grows muscle
            </p>
          </div>
        </>
      )}

      <div className="section-title">Exercises</div>
      {s.exercises.map((e) => {
        const ex = exMap[e.exerciseId]
        const done = e.sets.filter((x) => x.done)
        if (!done.length) return null
        const ests = done.map(est)
        const topAt = ests.indexOf(Math.max(...ests)) // first best set only, even on ties
        const isPR = prs.includes(e.exerciseId)
        return (
          <div key={e.id} className="card recap-ex">
            <button className="recap-ex-head" onClick={() => ex && push({ kind: 'exercise', id: ex.id })}>
              <b className="ellipsis">{ex?.name ?? 'Exercise'}</b>
              <span className="tiny num" style={{ marginLeft: 'auto' }}>
                {done.length} {done.length === 1 ? 'set' : 'sets'}
              </span>
            </button>
            {done.map((set, i) => {
              const v = ests[i]
              const best = i === topAt && v > 0
              return (
                <div key={set.id} className={`recap-set num ${best ? 'best' : ''}`}>
                  {/* the record-setting set wears a trophy in place of its number */}
                  <span className={`recap-set-n ${best && isPR ? 'pr' : ''}`} aria-label={best && isPR ? 'Personal record' : undefined}>
                    {best && isPR ? <Trophy size={12} strokeWidth={2.6} /> : set.warmup ? 'W' : i + 1}
                  </span>
                  <span className="recap-set-v">{fmtSet(set)}</span>
                  <span className="tiny">{v ? `1RM ${fmtNum(Math.round(toShown(v)))}` : set.effort ? `${set.effort}/5` : ''}</span>
                </div>
              )
            })}
          </div>
        )
      })}

      <div style={{ height: 16 }} />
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
