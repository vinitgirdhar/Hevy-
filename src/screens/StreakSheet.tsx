import { useShallow } from 'zustand/react/shallow'
import { Flame, Trophy } from 'lucide-react'
import { useStore } from '../store'
import { NavHeader, Stepper } from '../components/ui'
import { addDays, startOfWeek, weeklyStreak } from '../brain/stats'
import { fmtDate } from '../lib/format'

export function StreakSheet() {
  const { sessions, profile, setProfile } = useStore(useShallow((s) => ({ sessions: s.sessions, profile: s.profile, setProfile: s.setProfile })))
  const now = Date.now()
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
        <Flame size={56} color="var(--accent-text)" fill={s.current ? 'var(--accent-soft)' : 'none'} />
        <div className="bigstat num" style={{ marginTop: 8 }}>
          {s.current}
        </div>
        <div className="muted">week streak</div>
        <div className="hstack" style={{ justifyContent: 'center', gap: 8, marginTop: 18 }}>
          {Array.from({ length: s.goal }, (_, i) => (
            <span key={i} style={{ width: 34, height: 8, borderRadius: 8, background: i < s.thisWeek ? 'var(--accent)' : 'var(--surface-3)' }} />
          ))}
        </div>
        <div className="tiny num" style={{ marginTop: 10 }}>
          {s.thisWeek >= s.goal
            ? 'This week is locked in 🔒'
            : `${s.goal - s.thisWeek} more workout${s.goal - s.thisWeek > 1 ? 's' : ''} this week to extend it`}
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
          {weeks.map((w) => (
            <div
              key={w.start}
              title={fmtDate(w.start)}
              style={{
                height: `${Math.max(8, (Math.min(w.count, 7) / 7) * 100)}%`,
                borderRadius: 6,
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
    </div>
  )
}
