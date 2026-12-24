import type { ReactNode } from 'react'
import { Check } from './icons'
import type { Challenge } from '../brain/game'
import { addDays, startOfWeek } from '../brain/stats'
import { plural } from '../lib/format'

/** Round gauge with anything in the middle. */
export function LevelRing({ frac, size, stroke, children }: { frac: number; size: number; stroke: number; children: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className="lv-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          className="arc"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0.015, Math.min(1, frac)))}
        />
      </svg>
      <span className="lv-in">{children}</span>
    </span>
  )
}

/** "5 days left" until the challenges change. */
export function weekLeft(now: number): string {
  const days = Math.ceil((addDays(startOfWeek(now), 7) - now) / 864e5)
  return days <= 1 ? 'Last day' : `${plural(days, 'day')} left`
}

export function ChallengeList({ items }: { items: Challenge[] }) {
  return (
    <div className="card quests">
      {items.map((c) => (
        <div key={c.id} className={`quest ${c.done ? 'done' : ''}`}>
          <span className="quest-tick">{c.done && <Check size={15} />}</span>
          <div>
            <div className="quest-top">
              <b>{c.title}</b>
              <span className="tiny num">{c.done ? 'Done' : c.progress}</span>
            </div>
            <span className="quest-bar">
              <i style={{ transform: `scaleX(${Math.min(1, c.have / c.target)})` }} />
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
