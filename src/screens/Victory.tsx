import { useEffect, useMemo, type CSSProperties } from 'react'
import { ChevronRight, Share, Trophy } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { celebrate } from '../components/Confetti'
import { CountUp } from '../components/CountUp'
import { LevelRing } from '../components/Progress'
import { RATINGS } from './FinishWorkout'
import { earnedBy, likeLifting } from '../brain/game'
import { sessionPRs, summarize } from '../brain/stats'
import { fmtDuration, plural } from '../lib/format'
import { toShown, weightUnit } from '../lib/units'

const OPEN_MS = 520 // the sheet is up by then

/** Straight after a workout: what you just did. What it earned in the side game is one quiet row at the end. */
export function Victory({ id }: { id: string }) {
  const sessions = useStore((s) => s.sessions)
  const goal = useStore((s) => s.profile.weeklyGoal)
  const exMap = useExerciseMap()
  const { pop, push } = useNav.getState() // actions only: never re-render on navigation
  const s = sessions.find((x) => x.id === id)
  const earned = useMemo(() => earnedBy(id, sessions, exMap, goal, Date.now()), [id, sessions, exMap, goal])
  useEffect(() => {
    const t = setTimeout(() => celebrate({ count: 130, power: 1050 }), OPEN_MS - 120)
    return () => clearTimeout(t)
  }, [])
  if (!s) return null

  const sum = summarize([s])
  const records = sessionPRs(s, sessions)
  const like = likeLifting(sum.volume, s.id)
  const { level, rank, into, need } = earned.after.level
  const extras = [
    level > earned.before.level.level && 'level up',
    earned.badges.length > 0 && plural(earned.badges.length, 'badge'),
    earned.challenges.length > 0 && plural(earned.challenges.length, 'challenge'),
  ].filter(Boolean)
  const stats: Array<[string, number, ((n: number) => string)?]> = [
    ['Time', sum.durationMs, fmtDuration],
    [sum.sets === 1 ? 'Set' : 'Sets', sum.sets],
    ['Reps', sum.reps],
  ]
  return (
    <div className="victory" style={{ '--mood': s.rating ? RATINGS[s.rating].color : 'var(--accent)' } as CSSProperties}>
      <div className="grabber" />
      <div className="vic-body">
        <p className="vic-kicker">Workout complete</p>
        <h2>{s.name}</h2>
        <div className="vic-hero num">
          {sum.volume > 0 ? (
            <>
              <CountUp value={toShown(sum.volume)} from={0} ms={1700} />
              <small>{weightUnit()}</small>
            </>
          ) : (
            <>
              <CountUp value={sum.reps || sum.sets} from={0} ms={1700} />
              <small>{sum.reps ? 'reps' : 'sets'}</small>
            </>
          )}
        </div>
        {like && (
          <p className="vic-like">
            That’s like lifting <b>{like}</b>
          </p>
        )}

        <div className="card vic-stats">
          {stats.map(([label, value, format]) => (
            <div key={label}>
              <b>
                <CountUp value={value} from={0} ms={1500} format={format} />
              </b>
              <span className="tiny">{label}</span>
            </div>
          ))}
        </div>

        {records.length > 0 && (
          <div className="card vic-records">
            <Trophy size={24} />
            <div>
              <b>{plural(records.length, 'new record')}</b>
              <span className="tiny">{records.map((x) => exMap[x]?.name ?? 'Exercise').join(', ')}</span>
            </div>
          </div>
        )}

        <button className="vic-game" onClick={() => push({ kind: 'trophies' }, 'sheet')}>
          <LevelRing frac={into / need} size={34} stroke={3.5}>
            <b className="num">{level}</b>
          </LevelRing>
          <span className="tiny num">{[`${rank} +${Math.max(0, earned.after.xp - earned.before.xp)} XP`, ...extras].join(' · ')}</span>
          <ChevronRight size={16} className="chev" />
        </button>
      </div>
      <div className="vic-foot">
        <button className="btn secondary" onClick={() => push({ kind: 'share', what: { type: 'session', id } }, 'sheet')}>
          <Share size={18} /> Share
        </button>
        <button className="btn" onClick={pop}>
          Done
        </button>
      </div>
    </div>
  )
}
