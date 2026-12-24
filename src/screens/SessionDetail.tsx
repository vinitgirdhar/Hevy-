import { useMemo, type CSSProperties } from 'react'
import { Clock, Share, SquarePen, Timer, Trophy } from '../components/icons'
import { RATINGS } from './FinishWorkout'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader } from '../components/ui'
import { ask } from '../components/Confirm'
import { sessionPRs, summarize } from '../brain/stats'
import { load } from '../brain/bodyweight'
import { setE1rm, WEEKLY_TARGET, workoutRecap, type WorkoutRecap } from '../brain/recap'
import { recoveryProfile } from '../brain/recovery'
import { likeLifting } from '../brain/game'
import { RecapHero } from '../components/RecapHero'
import { fmtDate, fmtDuration, fmtNum, fmtRest, fmtSet, fmtTime } from '../lib/format'
import { fmtVolume, toShown, weightUnit } from '../lib/units'
import { TILE } from '../theme'
import type { SetEntry } from '../types'

type History = WorkoutRecap['history'][string] | undefined
const pctOf = (a: number, b: number) => Math.round((a / b - 1) * 100)

/** Today's strongest set: the exercise and set on the left, its estimated 1RM on the right, and how it sits against your best. */
function TopSet({ best, history, name, onOpen }: { best: NonNullable<WorkoutRecap['best']>; history: History; name?: string; onOpen: () => void }) {
  const before = history?.bestBefore ?? 0
  const isNew = best.e1rm > before
  const fill = before ? Math.min(1, best.e1rm / before) : 1
  return (
    <button className="card top-set" onClick={onOpen}>
      <div className="ts-main">
        <span className="recap-k">
          <i className="ts-dot" />
          Top set
        </span>
        <b className="ts-name ellipsis">{name ?? 'Exercise'}</b>
        <span className="ts-set num">{fmtSet(best.set)}</span>
      </div>
      <div className="ts-side">
        <b className="ts-num num">{fmtNum(Math.round(toShown(best.e1rm)))}</b>
        <span className="tiny">{weightUnit()} · est. 1RM</span>
      </div>
      <div className="ts-meter">
        <span className="ts-track">
          <i style={{ ['--w' as string]: fill }} />
        </span>
        <span className={`tiny num ${isNew ? 'ts-new' : ''}`}>
          {!before ? 'First time logged' : isNew ? `New best · +${pctOf(best.e1rm, before)}%` : `${Math.round(fill * 100)}% of your best`}
        </span>
      </div>
    </button>
  )
}

/** One exercise: name, sets and volume, change vs last time, then each set with a strength bar. */
function ExerciseCard({ name, sets, pr, history, onOpen }: { name: string; sets: SetEntry[]; pr: boolean; history: History; onOpen: () => void }) {
  const ests = sets.map(setE1rm)
  const top = Math.max(0, ...ests)
  const topAt = ests.indexOf(top) // first best set only, even on ties
  const vol = sets.reduce((a, x) => a + load(x) * x.reps, 0)
  // bars start at 70% of the top set, so a few kilos' difference is visible instead of every bar looking full
  const meter = (v: number) => (top ? Math.max(0.04, (v - top * 0.7) / (top * 0.3)) : 0)
  const last = history?.lastTop ?? null
  const d = last && top ? pctOf(top, last) : null
  let n = 0
  return (
    <div className="card exc">
      <button className="exc-head" onClick={onOpen}>
        <span className="exc-title">
          <b className="ellipsis">{name}</b>
          <span className="tiny num">
            {sets.length} {sets.length === 1 ? 'set' : 'sets'}
            {vol > 0 && ` · ${fmtVolume(vol)}`}
          </span>
        </span>
        <span className={`exc-delta ${last === null ? 'new' : d! > 0 ? 'up' : ''}`}>
          {last === null ? 'New' : !top ? '' : d === 0 ? 'Same as last' : `${d! > 0 ? '↑' : '↓'} ${Math.abs(d!)}%`}
        </span>
      </button>
      {sets.map((set, i) => {
        if (!set.warmup) n++
        const isTop = i === topAt && top > 0
        return (
          <div key={set.id} className={`exc-set num ${isTop ? 'top' : ''}`} style={{ animationDelay: `${i * 40}ms` }}>
            {/* the record-setting set wears a trophy in place of its number */}
            <span className={`exc-n ${isTop && pr ? 'pr' : ''}`} aria-label={isTop && pr ? 'Personal record' : undefined}>
              {isTop && pr ? <Trophy size={12} /> : set.warmup ? 'W' : n}
            </span>
            <span className="exc-v">{fmtSet(set)}</span>
            <span className="exc-meter">
              <i style={{ ['--w' as string]: meter(ests[i]), animationDelay: `${150 + i * 50}ms` }} />
            </span>
            <span className="exc-1rm">{ests[i] ? fmtNum(Math.round(toShown(ests[i]))) : set.effort ? `${set.effort}/5` : ''}</span>
          </div>
        )
      })}
      {top > 0 && <p className="exc-foot tiny">Each set's estimated 1-rep max</p>}
    </div>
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
  const { pop, push } = useNav.getState() // actions only: never re-render on navigation
  const profile = useStore((st) => st.profile)
  const recap = useMemo(() => (s ? workoutRecap(s, all, exMap, recoveryProfile(profile)) : null), [s, all, exMap, profile])
  if (!s || !recap) return <NavHeader title="Session" />
  const sum = summarize([s])
  const prs = sessionPRs(s, all)
  const like = likeLifting(sum.volume, s.id)

  return (
    <div className="scroll recap">
      <NavHeader
        title=""
        right={
          <div className="hstack" style={{ gap: 8 }}>
            <button className="gbtn glass" onClick={() => push({ kind: 'sessionEdit', id: s.id }, 'sheet')}>
              <SquarePen size={18} /> Edit
            </button>
            <button className="gbtn icon glass" aria-label="Share" onClick={() => push({ kind: 'share', what: { type: 'session', id: s.id } }, 'sheet')}>
              <Share size={19} />
            </button>
          </div>
        }
      />
      <p className="recap-date">
        {fmtDate(s.startedAt, { weekday: 'long', day: 'numeric', month: 'long' })} · {fmtTime(s.startedAt)}
      </p>
      <div className="large-title" style={{ marginBottom: s.rating ? 8 : 14 }}>
        {s.name}
      </div>
      {s.rating && (
        <span className="rating-pill" style={{ '--mood': RATINGS[s.rating].color } as CSSProperties}>
          {RATINGS[s.rating].name} · {s.rating}/6
        </span>
      )}

      <RecapHero s={s} recap={recap} exMap={exMap} />
      <p className="recap-nth tiny">
        {recap.nth === 1 ? `Your first ${s.name} workout` : `${s.name} workout #${recap.nth}`}
        {like && ` · like lifting ${like}`}
      </p>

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
        <TopSet
          best={recap.best}
          history={recap.history[recap.best.exerciseId]}
          name={exMap[recap.best.exerciseId]?.name}
          onOpen={() => push({ kind: 'exercise', id: recap.best!.exerciseId })}
        />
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
        return (
          <ExerciseCard
            key={e.id}
            name={ex?.name ?? 'Exercise'}
            sets={done}
            pr={prs.includes(e.exerciseId)}
            history={recap.history[e.exerciseId]}
            onOpen={() => ex && push({ kind: 'exercise', id: ex.id })}
          />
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
