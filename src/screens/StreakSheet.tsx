import { useShallow } from 'zustand/react/shallow'
import { Medal, Trophy } from '../components/icons'
import { useStore } from '../store'
import { useNav } from '../nav'
import { TILE } from '../theme'
import { useGame } from '../lib/useGame'
import { NavHeader, Row, Stepper } from '../components/ui'
import { addDays, startOfWeek, weeklyStreak } from '../brain/stats'
import { fmtDate, plural } from '../lib/format'
import { CountUp } from '../components/CountUp'
import { LiveFlame } from '../components/LiveFlame'

export function StreakSheet() {
  const { sessions, profile, setProfile } = useStore(useShallow((s) => ({ sessions: s.sessions, profile: s.profile, setProfile: s.setProfile })))
  const now = Date.now()
  const game = useGame(now)
  const push = useNav((n) => n.push)
  const s = weeklyStreak(sessions, profile.weeklyGoal, now)
  const thisWeek = startOfWeek(now)
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(thisWeek, -7 * (11 - i))
    const count = sessions.filter((x) => x.startedAt >= start && x.startedAt < addDays(start, 7)).length
    return { start, count }
  })

  return (
    <div className="scroll">
      <NavHeader title="Streak" />
      <div className="card" style={{ textAlign: 'center', padding: 26 }}>
        <LiveFlame lit={s.current > 0} />
        <div className="bigstat num" style={{ marginTop: 10 }}>
          <CountUp value={s.current} from={0} ms={1100} />
        </div>
        <div className="muted">week streak</div>
        <div className="hstack" style={{ justifyContent: 'center', gap: 8, marginTop: 18 }}>
          {Array.from({ length: s.goal }, (_, i) => (
            <span key={i} className={`goal-pip ${i < s.thisWeek ? 'on' : ''}`} style={{ animationDelay: `${450 + i * 110}ms` }} />
          ))}
        </div>
        <div className="tiny num" style={{ marginTop: 10 }}>
          {s.thisWeek >= s.goal
            ? 'This week is locked in 🔒'
            : `${plural(s.goal - s.thisWeek, 'more workout')} this week to ${s.current ? 'extend it' : 'light it'}`}
        </div>
      </div>

      <div className="section-title">Goal</div>
      <div className="card hstack">
        <div style={{ flex: 1 }}>
          <b>Workouts per week</b>
          <div className="tiny">Weeks run Sunday → Saturday</div>
        </div>
        <Stepper value={profile.weeklyGoal} min={1} max={7} onChange={(weeklyGoal) => setProfile({ weeklyGoal })} />
      </div>

      <div className="section-title">
        <span>Last 12 weeks</span>
        <span className="hstack" style={{ gap: 4 }}>
          <Trophy size={14} /> best {s.best}
        </span>
      </div>
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 5, alignItems: 'end', height: 90 }}>
          {weeks.map((w, i) => (
            <div
              key={w.start}
              className="wk-bar"
              title={fmtDate(w.start)}
              style={{
                height: `${Math.max(8, (Math.min(w.count, 7) / 7) * 100)}%`,
                borderRadius: 6,
                animationDelay: `${180 + i * 35}ms`,
                background: w.count >= s.goal ? 'var(--accent)' : w.count ? 'var(--surface-3)' : 'var(--surface-2)',
              }}
            />
          ))}
        </div>
        <div className="hstack tiny" style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <span>{fmtDate(weeks[0].start, { day: 'numeric', month: 'short' })}</span>
          <span>This week</span>
        </div>
      </div>

      <div className="group" style={{ marginTop: 22 }}>
        <Row
          tint={TILE.violet}
          icon={<Medal />}
          label="Levels and badges"
          value={`Level ${game.level.level}`}
          chevron
          onClick={() => push({ kind: 'trophies' }, 'sheet')}
        />
      </div>
    </div>
  )
}
