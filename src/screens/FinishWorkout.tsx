import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { FireLayer } from '../components/FireLayer'
import { useNav } from '../nav'
import { haptic, tick } from '../lib/haptics'
import type { WorkoutRating } from '../types'

/** How a workout felt, 1–6. Six is Gandfaad: beyond your best. */
export const RATINGS: Record<WorkoutRating, { name: string; line: string }> = {
  1: { name: 'Easy', line: 'Light day, plenty left in the tank' },
  2: { name: 'Steady', line: 'Comfortable and consistent' },
  3: { name: 'Solid', line: 'Good, honest work' },
  4: { name: 'Hard', line: 'Pushed close to the limit' },
  5: { name: 'All-out', line: 'Nothing left at the end' },
  6: { name: 'Gandfaad', line: 'Beyond your best. Legendary.' },
}

// the dial: a 250° arc open at the bottom, six segments with gaps
const CX = 120
const CY = 120
const R = 92
const START = 145 // degrees, clockwise from 3 o'clock
const SWEEP = 250
const GAP = 13
const seg = (SWEEP - GAP * 5) / 6
const polar = (deg: number, r = R) => [CX + r * Math.cos((deg * Math.PI) / 180), CY + r * Math.sin((deg * Math.PI) / 180)]
function arc(a0: number, a1: number) {
  const [x0, y0] = polar(a0)
  const [x1, y1] = polar(a1)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}
const segStart = (i: number) => START + i * (seg + GAP)
const segMid = (l: WorkoutRating) => segStart(l - 1) + seg / 2
// knob spring: [stiffness, damping]. Tight while it follows the finger, a soft landing when it snaps
const FOLLOW: [number, number] = [1100, 60]
const SETTLE: [number, number] = [380, 30]
const FIRE_FROM: Record<WorkoutRating, 0 | 1 | 2 | 3> = { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2, 6: 3 }

interface Props {
  /** unchecked sets that finishing drops */
  dropped: number
  onFinish: (rating?: WorkoutRating) => void
}

/** Finish a workout: rate how it felt on a dial (optional), then save. */
export function FinishWorkout({ dropped, onFinish }: Props) {
  const { pop } = useNav.getState() // actions only: never re-render on navigation
  const [level, setLevel] = useState<WorkoutRating | undefined>()
  const svg = useRef<SVGSVGElement>(null)
  const knobRef = useRef<SVGGElement>(null)
  const fillRef = useRef<SVGPathElement>(null)
  const dragging = useRef(false)
  const levelRef = useRef(level)
  levelRef.current = level
  // the knob's angle is simulated here and painted straight to the DOM each frame: it glides along the
  // ring (not a straight line between stops), follows the finger smoothly, and never waits on React
  const sim = useRef({ a: START, v: 0, to: START, spring: SETTLE, raf: 0, last: 0, shown: false })

  const paint = () => {
    const { a } = sim.current
    knobRef.current?.setAttribute('transform', `rotate(${a.toFixed(2)} ${CX} ${CY})`)
    // the lit part of the ring ends exactly under the knob
    fillRef.current?.setAttribute('d', a > START - 6 ? arc(START - 6, a) : '')
  }
  const step = (t: number) => {
    const s = sim.current
    const dt = Math.min(1 / 30, (t - s.last) / 1000 || 1 / 60)
    s.last = t
    const [k, c] = s.spring
    // fixed 4 ms sub-steps: stable however long the frame was (a slow phone, a backgrounded tab)
    for (let left = dt; left > 0; left -= 0.004) {
      const h = Math.min(0.004, left)
      s.v += (k * (s.to - s.a) - c * s.v) * h
      s.a += s.v * h
    }
    paint()
    if (Math.abs(s.to - s.a) < 0.05 && Math.abs(s.v) < 0.5) {
      s.a = s.to
      paint()
      s.raf = 0
      return
    }
    s.raf = requestAnimationFrame(step)
  }
  const aim = (deg: number, spring: [number, number]) => {
    const s = sim.current
    s.to = deg
    s.spring = spring
    if (!s.shown) {
      // first touch: appear at the finger, don't fly in from the start of the ring
      s.shown = true
      s.a = deg
      s.v = 0
      paint()
      return
    }
    if (!s.raf) {
      s.last = performance.now()
      s.raf = requestAnimationFrame(step)
    }
  }
  useEffect(() => () => cancelAnimationFrame(sim.current.raf), [])

  const pick = (l: WorkoutRating) => {
    if (l === levelRef.current) return
    levelRef.current = l
    if (l === 6) haptic()
    else tick()
    setLevel(l)
  }
  // finger → angle on the ring (clamped to its ends; the open gap at the bottom snaps to the nearer end)
  const angleAt = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const k = r.width / 240
    const deg = (Math.atan2((e.clientY - r.top) / k - CY, (e.clientX - r.left) / k - CX) * 180) / Math.PI
    let rel = (((deg - START) % 360) + 360) % 360
    if (rel > SWEEP) rel = rel > SWEEP + (360 - SWEEP) / 2 ? 0 : SWEEP
    return START + rel
  }
  const levelAt = (deg: number) => (Math.max(0, Math.min(5, Math.floor((deg - START + GAP / 2) / (seg + GAP)))) + 1) as WorkoutRating
  const drag = (e: PointerEvent) => {
    const deg = angleAt(e)
    const l = levelAt(deg)
    pick(l)
    // follow the finger within the stop; between stops it leans toward the finger but stays on the ring
    aim(deg, FOLLOW)
  }
  const release = () => {
    if (!dragging.current) return
    dragging.current = false
    if (levelRef.current) aim(segMid(levelRef.current), SETTLE)
  }
  const keyTo = (l: WorkoutRating) => {
    pick(l)
    aim(segMid(l), SETTLE)
  }

  const fire = level === 6
  const heat = level ? FIRE_FROM[level] : 0
  const info = level ? RATINGS[level] : undefined
  const [kx, ky] = polar(0)
  return (
    <div className={`finish-sheet heat-${heat} ${fire ? 'blaze' : ''}`}>
      {/* Hard → embers, All-out → flames, Gandfaad → a full blaze with sparks */}
      <div className="blaze-fx" aria-hidden>
        <FireLayer heat={heat} />
      </div>
      <div className="grabber" />
      <h2>How was it?</h2>
      <p className="tiny fs-sub">Rate your workout. Drag around the dial.</p>

      <div className="fs-dial">
        <svg
          ref={svg}
          viewBox="0 0 240 240"
          role="slider"
          aria-label="Workout rating"
          aria-valuemin={1}
          aria-valuemax={6}
          aria-valuenow={level}
          aria-valuetext={info?.name}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') keyTo(Math.min(6, (level ?? 0) + 1) as WorkoutRating)
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') keyTo(Math.max(1, (level ?? 2) - 1) as WorkoutRating)
          }}
          onPointerDown={(e) => {
            dragging.current = true
            drag(e)
            try {
              e.currentTarget.setPointerCapture(e.pointerId) // keep the drag when the finger slides off the ring
            } catch {
              // pointer already gone (a very quick tap): the level is picked anyway
            }
          }}
          onPointerMove={(e) => dragging.current && drag(e)}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <defs>
            <linearGradient id="fs-fire" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#e8320c" />
              <stop offset="0.55" stopColor="#ff7a12" />
              <stop offset="1" stopColor="#ffc94a" />
            </linearGradient>
            {/* the lit fill: a thick arc from the start of the ring to the knob, redrawn each frame */}
            <mask id="fs-lit" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
              <path ref={fillRef} fill="none" stroke="#fff" strokeWidth="34" />
            </mask>
          </defs>
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d={arc(segStart(i), segStart(i) + seg)} className="fs-seg" />
          ))}
          <g mask="url(#fs-lit)" className="fs-lit" style={heat ? { stroke: 'url(#fs-fire)' } : undefined}>
            {Array.from({ length: 6 }, (_, i) => (
              <path key={i} d={arc(segStart(i), segStart(i) + seg)} />
            ))}
          </g>
          <g ref={knobRef} className={`fs-knob ${level ? 'on' : ''}`}>
            <circle cx={kx} cy={ky} r="11" />
          </g>
        </svg>
        <div className="fs-center">
          {info ? (
            <>
              <b key={level} className="fs-name">
                {info.name}
              </b>
              <span className="fs-level num">{level} / 6</span>
            </>
          ) : (
            <span className="fs-empty">Tap a level</span>
          )}
        </div>
      </div>
      <p className="fs-line">{info?.line ?? ' '}</p>
      {dropped > 0 && (
        <p className="tiny fs-dropped">
          {dropped} unchecked set{dropped > 1 ? 's are' : ' is'} left out.
        </p>
      )}

      <button
        className="btn fs-go"
        onClick={() => {
          pop()
          onFinish(level)
        }}
      >
        {fire ? 'Finish like a legend' : 'Finish workout'}
      </button>
      <button className="ob-skip" onClick={pop}>
        Keep training
      </button>
    </div>
  )
}
