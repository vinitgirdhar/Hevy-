import { useMemo } from 'react'
import { Clock, Share, Timer, Trophy, Zap } from 'lucide-react'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader } from '../components/ui'
import { ask } from '../components/Confirm'
import { sessionPRs, summarize } from '../brain/stats'
import { e1rm } from '../brain/recovery'
import { load } from '../brain/bodyweight'
import { workoutRecap, type RecapRing } from '../brain/recap'
import { fmtDate, fmtDuration, fmtNum, fmtRest, fmtSet, fmtTime } from '../lib/format'
import { fmtVolume, toShown, weightUnit } from '../lib/units'
import { TILE } from '../theme'

const RINGS = [
  { key: 'volume', label: 'Volume', color: TILE.pink },
  { key: 'sets', label: 'Sets', color: TILE.green },
  { key: 'reps', label: 'Reps', color: TILE.cyan },
] as const
const STROKE = 14
const RADII = [66, 49, 32]

/** Three Activity-style rings: each fills to how this workout compares with the last time you did it. */
function Rings({ rings }: { rings: RecapRing[] }) {
  return (
    <svg className="recap-rings" viewBox="0 0 156 156" width="156" height="156" aria-hidden>
      {rings.map((r, i) => {
        const c = 2 * Math.PI * RADII[i]
        const fill = r.ratio === null ? 1 : Math.min(1, r.ratio)
        return (
          <g key={i} style={{ color: RINGS[i].color }}>
            <circle cx="78" cy="78" r={RADII[i]} className="track" strokeWidth={STROKE} />
            <circle
              cx="78"
              cy="78"
              r={RADII[i]}
              className={`bar ${r.ratio !== null && r.ratio > 1 ? 'over' : ''}`}
              strokeWidth={STROKE}
              style={{ ['--c' as string]: c, ['--off' as string]: c * (1 - fill), animationDelay: `${i * 120}ms` }}
            />
          </g>
        )
      })}
    </svg>
  )
}

function Delta({ r }: { r: RecapRing }) {
  if (r.ratio === null) return <span className="recap-delta first">First time</span>
  const d = Math.round((r.ratio - 1) * 100)
  return <span className={`recap-delta ${d >= 0 ? 'up' : 'down'}`}>{d === 0 ? 'Same as last' : `${d > 0 ? '+' : ''}${d}% vs last`}</span>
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
  const ringVals = [fmtVolume(recap.volume.value), String(recap.sets.value), String(recap.reps.value)]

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

      {/* hero: rings against last time, with the numbers beside them */}
      <div className="card recap-hero">
        <Rings rings={[recap.volume, recap.sets, recap.reps]} />
        <div className="recap-legend">
          {RINGS.map((r, i) => (
            <div key={r.key} className="recap-leg" style={{ animationDelay: `${150 + i * 80}ms` }}>
              <span className="tiny" style={{ color: r.color }}>
                {r.label}
              </span>
              <b className="num">{ringVals[i]}</b>
              <Delta r={recap[r.key]} />
            </div>
          ))}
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
            <Zap size={20} />
          </span>
          <span className="recap-best-txt">
            <span className="tiny">Top set</span>
            <b>{exMap[recap.best.exerciseId]?.name ?? 'Exercise'}</b>
            <span className="tiny num">
              {fmtSet(recap.best.set)} · est. 1RM {fmtNum(Math.round(toShown(recap.best.e1rm)))} {weightUnit()}
            </span>
          </span>
        </button>
      )}

      {recap.muscles.length > 0 && (
        <>
          <div className="section-title">Muscles worked</div>
          <div className="card recap-muscles">
            {recap.muscles.map((m, i) => (
              <div key={m.id} className="recap-mus">
                <span className="recap-mus-name">{m.name}</span>
                <span className="recap-bar">
                  <i style={{ ['--w' as string]: m.share, animationDelay: `${200 + i * 70}ms` }} />
                </span>
                <span className="tiny num recap-mus-n">{fmtNum(m.sets)} sets</span>
              </div>
            ))}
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
              {isPR && (
                <span className="tag accent">
                  <Trophy size={11} /> PR
                </span>
              )}
              <span className="tiny num" style={{ marginLeft: 'auto' }}>
                {done.length} {done.length === 1 ? 'set' : 'sets'}
              </span>
            </button>
            {done.map((set, i) => {
              const v = ests[i]
              const best = i === topAt && v > 0
              return (
                <div key={set.id} className={`recap-set num ${best ? 'best' : ''}`}>
                  <span className="recap-set-n">{set.warmup ? 'W' : i + 1}</span>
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
