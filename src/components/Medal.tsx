import { useId, type CSSProperties } from 'react'
import { Compass, Dumbbell, Flame, Moon, Mountain, PersonStanding, Repeat2, Sunrise, Swords, Timer, Trophy, Weight, type Icon } from './icons'
import type { Badge, BadgeId } from '../brain/game'

const ICON: Record<BadgeId, Icon> = {
  workouts: Dumbbell,
  streak: Flame,
  volume: Weight,
  records: Trophy,
  reps: Repeat2,
  hours: Timer,
  early: Sunrise,
  night: Moon,
  variety: Compass,
  balance: PersonStanding,
  big: Mountain,
  challenges: Swords,
}

/** light, middle, dark, engraving */
const METAL: Record<1 | 2 | 3 | 4, [string, string, string, string]> = {
  1: ['#ffd9b8', '#c98452', '#6e3a1a', '#4d2610'],
  2: ['#ffffff', '#b4bcc8', '#5d6673', '#3b424d'],
  3: ['#fff3bf', '#ecb62f', '#8a5a06', '#5e3c02'],
  4: ['#f2fdff', '#7fd0ff', '#5b52e0', '#22267a'],
}

const hex = (r: number): Array<[number, number]> =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]
  })
const pts = (r: number) =>
  hex(r)
    .map((p) => p.map((v) => v.toFixed(2)).join())
    .join(' ')
const FACETS = hex(36)

interface Props {
  id: BadgeId
  tier: Badge['tier']
  size?: number
  /** light sweeps across it now and then */
  shine?: boolean
}

/** A cut-metal medal: Bronze, Silver, Gold or Diamond; a flat outline while locked. */
export function Medal({ id, tier, size = 76, shine }: Props) {
  const uid = useId()
  const Icon = ICON[id]
  const metal = tier ? METAL[tier] : undefined
  return (
    <span className={`medal ${metal ? '' : 'locked'}`} style={{ width: size, height: size, '--engrave': metal?.[3] } as CSSProperties}>
      <svg viewBox="0 0 100 100" aria-hidden>
        {metal ? (
          <>
            <defs>
              <linearGradient id={`${uid}r`} gradientUnits="userSpaceOnUse" x1="18" y1="6" x2="82" y2="94">
                <stop offset="0" stopColor={metal[0]} />
                <stop offset="0.42" stopColor={metal[1]} />
                <stop offset="0.78" stopColor={metal[2]} />
                <stop offset="1" stopColor={metal[1]} />
              </linearGradient>
              <linearGradient id={`${uid}f`} gradientUnits="userSpaceOnUse" x1="76" y1="12" x2="26" y2="90">
                <stop offset="0" stopColor={metal[0]} />
                <stop offset="0.55" stopColor={metal[1]} />
                <stop offset="1" stopColor={metal[2]} />
              </linearGradient>
            </defs>
            <polygon points={pts(40)} fill={`url(#${uid}r)`} stroke={`url(#${uid}r)`} strokeWidth="13" strokeLinejoin="round" />
            <polygon points={pts(35)} fill={`url(#${uid}f)`} stroke={metal[2]} strokeOpacity="0.55" strokeWidth="6" strokeLinejoin="round" />
            {FACETS.map((p, i) => {
              const q = FACETS[(i + 1) % 6]
              return (
                <polygon key={i} points={`50,50 ${p.join()} ${q.join()}`} fill={i % 2 ? '#fff' : '#000'} opacity={[0.05, 0.16, 0.09, 0.05, 0.07, 0.24][i]} />
              )
            })}
            <polygon points={pts(37.5)} fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="1" strokeLinejoin="round" />
          </>
        ) : (
          <polygon points={pts(40)} strokeWidth="11" strokeLinejoin="round" className="medal-blank" />
        )}
      </svg>
      <Icon className="medal-icon" size={size * 0.38} />
      {metal && shine && <i className="medal-shine" />}
    </span>
  )
}
