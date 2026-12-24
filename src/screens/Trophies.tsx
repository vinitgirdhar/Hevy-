import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { useNav } from '../nav'
import { NavHeader } from '../components/ui'
import { Medal } from '../components/Medal'
import { CountUp } from '../components/CountUp'
import { ChallengeList, LevelRing, weekLeft } from '../components/Progress'
import { TIERS, type Badge, type BadgeId } from '../brain/game'
import { useGame } from '../lib/useGame'
import { fmtNum } from '../lib/format'
import { fmtVolume } from '../lib/units'
import { haptic } from '../lib/haptics'
import { reducedMotion } from '../lib/motion'

const amount = (id: BadgeId, n: number): string =>
  id === 'volume' ? fmtVolume(n) : id === 'hours' ? `${fmtNum(Math.floor(n * 10) / 10)} h` : fmtNum(Math.floor(n))

/** Level, this week's challenges and every badge. */
export function Trophies() {
  const game = useGame()
  const push = useNav((s) => s.push)
  const { level, rank, into, need } = game.level
  const earned = game.badges.filter((b) => b.tier).length
  // earned first (best metal on top), then the ones closest to unlocking
  const badges = [...game.badges].sort((a, b) => b.tier - a.tier || b.have / b.goal - a.have / a.goal)
  return (
    <div className="scroll trophies">
      <NavHeader title="Progress" />
      <div className="card lv-hero">
        <LevelRing frac={into / need} size={148} stroke={10}>
          <small>Level</small>
          <b>
            <CountUp value={level} from={1} ms={1100} />
          </b>
        </LevelRing>
        <h2>{rank}</h2>
        <p className="tiny num">
          {(need - into).toLocaleString('en-US')} XP to level {level + 1} · {game.xp.toLocaleString('en-US')} XP in all
        </p>
      </div>

      <div className="section-title">
        <span>This week’s challenges</span>
        <span>{weekLeft(Date.now())}</span>
      </div>
      <ChallengeList items={game.challenges} />

      <div className="section-title">
        <span>Badges</span>
        <span className="num">
          {earned} of {game.badges.length}
        </span>
      </div>
      <div className="card badge-grid">
        {badges.map((b, i) => (
          <button key={b.id} style={{ '--i': i } as CSSProperties} onClick={() => push({ kind: 'badge', id: b.id }, 'half')}>
            <Medal id={b.id} tier={b.tier} size={78} shine={b.tier >= 3} />
            <b>{b.name}</b>
            <span className="tiny num">{b.tier ? TIERS[b.tier - 1] : `${amount(b.id, b.have)} / ${amount(b.id, b.goal)}`}</span>
          </button>
        ))}
      </div>
      <p className="tiny xp-key">10 XP a set · 30 a record · 40 a workout · 100 a challenge</p>
    </div>
  )
}

const LAYERS = [-4, -2, 0, 2, 4]

/** The medal as a solid piece you can spin with a finger; it swings back to face you. */
function SpinMedal({ badge }: { badge: Badge }) {
  const el = useRef<HTMLDivElement>(null)
  const m = useRef({ angle: reducedMotion() ? 0 : -540, v: 0, held: false, x: 0, t: 0, raf: 0 })
  const paint = () => el.current && (el.current.style.transform = `rotateY(${m.current.angle}deg)`)
  const run = () => {
    const s = m.current
    cancelAnimationFrame(s.raf)
    let last = performance.now()
    const frame = (t: number) => {
      const dt = Math.min(0.034, (t - last) / 1000)
      last = t
      // a soft spring towards the nearest full turn, so a flick can carry it right around
      const home = Math.round((s.angle + s.v * 0.25) / 360) * 360
      s.v += ((home - s.angle) * 26 - s.v * 4.2) * dt
      s.angle += s.v * dt
      if (Math.abs(s.v) < 1 && Math.abs(home - s.angle) < 0.2) {
        s.angle = 0
        return void paint()
      }
      paint()
      s.raf = requestAnimationFrame(frame)
    }
    s.raf = requestAnimationFrame(frame)
  }
  useEffect(() => {
    paint()
    if (m.current.angle) run()
    const s = m.current
    return () => cancelAnimationFrame(s.raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const release = () => {
    if (!m.current.held) return
    m.current.held = false
    run()
  }
  return (
    <div
      className="spin"
      onPointerDown={(e: PointerEvent) => {
        haptic()
        cancelAnimationFrame(m.current.raf)
        Object.assign(m.current, { held: true, x: e.clientX, t: e.timeStamp, v: 0 })
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e: PointerEvent) => {
        const s = m.current
        if (!s.held) return
        const d = (e.clientX - s.x) * 0.9
        const dt = Math.max(1, e.timeStamp - s.t) / 1000
        Object.assign(s, { x: e.clientX, t: e.timeStamp, v: s.v * 0.6 + (d / dt) * 0.4, angle: s.angle + d })
        paint()
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="spin-in" ref={el}>
        {(badge.tier ? LAYERS : [0]).map((z, i, all) => (
          <span key={z} style={{ transform: `translateZ(${z}px)${i === 0 && all.length > 1 ? ' rotateY(180deg)' : ''}` }}>
            <Medal id={badge.id} tier={badge.tier} size={168} shine={i === all.length - 1} />
          </span>
        ))}
      </div>
    </div>
  )
}

/** One badge up close: spin it, see how far the next metal is. */
export function BadgeSheet({ id }: { id: BadgeId }) {
  const badge = useGame().badges.find((b) => b.id === id)!
  const top = badge.tier === 4
  return (
    <div className="badge-sheet">
      <div className="grabber" />
      <SpinMedal badge={badge} />
      <h2>{badge.name}</h2>
      <p>{badge.tier ? TIERS[badge.tier - 1] : 'Locked'}</p>
      <div className="badge-next">
        <div className="quest-top">
          <b>{badge.ask}</b>
          {badge.tier < 4 && <span className="tiny">{TIERS[badge.tier as 0 | 1 | 2 | 3]}</span>}
        </div>
        <span className="quest-bar">
          <i style={{ transform: `scaleX(${Math.min(1, badge.have / badge.goal)})` }} />
        </span>
        <span className="tiny num">{top ? `${amount(id, badge.have)} so far` : `${amount(id, badge.have)} of ${amount(id, badge.goal)}`}</span>
      </div>
      <div className="badge-tiers">
        {badge.goals.map((g, i) => (
          <span key={g} className={badge.tier > i ? 'on' : ''}>
            <Medal id={id} tier={badge.tier > i ? ((i + 1) as Badge['tier']) : 0} size={44} />
            <small className="num">{amount(id, g)}</small>
          </span>
        ))}
      </div>
    </div>
  )
}
