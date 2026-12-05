import { useRef, useState, type PointerEvent } from 'react'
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

interface Props {
  /** unchecked sets that finishing drops */
  dropped: number
  onFinish: (rating?: WorkoutRating) => void
}

/** Finish a workout: rate how it felt on a dial (optional), then save. */
export function FinishWorkout({ dropped, onFinish }: Props) {
  const { pop } = useNav()
  const [level, setLevel] = useState<WorkoutRating | undefined>()
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)

  const pick = (l: WorkoutRating | undefined) => {
    if (!l || l === level) return
    if (l === 6) haptic()
    else tick()
    setLevel(l)
  }
  // finger angle around the dial → the segment under it
  const fromPointer = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const k = r.width / 240
    let deg = (Math.atan2((e.clientY - r.top) / k - CY, (e.clientX - r.left) / k - CX) * 180) / Math.PI
    if (deg < 0) deg += 360
    let rel = deg - START
    if (rel < -40) rel += 360
    if (rel > SWEEP + 40) return undefined // the open gap at the bottom
    const i = Math.max(0, Math.min(5, Math.floor(Math.max(0, Math.min(SWEEP - 0.01, rel)) / (seg + GAP))))
    return (i + 1) as WorkoutRating
  }

  const fire = level === 6
  const info = level ? RATINGS[level] : undefined
  const knob = level ? polar(segStart(level - 1) + seg / 2) : undefined
  return (
    <div className={`finish-sheet ${fire ? 'blaze' : ''}`}>
      {/* level 6: real fire rises behind everything, with a few sparks drifting up */}
      {fire && (
        <div className="blaze-fx" aria-hidden>
          <FireLayer />
          <div className="sparks">
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} style={{ left: `${10 + ((i * 41) % 80)}%`, animationDelay: `${(i * 0.53) % 3}s`, animationDuration: `${2.6 + (i % 3) * 0.7}s` }} />
            ))}
          </div>
        </div>
      )}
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
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') pick(Math.min(6, (level ?? 0) + 1) as WorkoutRating)
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') pick(Math.max(1, (level ?? 2) - 1) as WorkoutRating)
          }}
          onPointerDown={(e) => {
            dragging.current = true
            pick(fromPointer(e))
            try {
              e.currentTarget.setPointerCapture(e.pointerId) // keep the drag when the finger slides off the ring
            } catch {
              // pointer already gone (a very quick tap): the level is picked anyway
            }
          }}
          onPointerMove={(e) => dragging.current && pick(fromPointer(e))}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          <defs>
            <linearGradient id="fs-fire" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#e8320c" />
              <stop offset="0.55" stopColor="#ff7a12" />
              <stop offset="1" stopColor="#ffc94a" />
            </linearGradient>
          </defs>
          {Array.from({ length: 6 }, (_, i) => {
            const on = level !== undefined && i < level
            return (
              <path
                key={i}
                d={arc(segStart(i), segStart(i) + seg)}
                className={`fs-seg ${on ? 'on' : ''} ${i === 5 ? 'last' : ''}`}
                style={on ? { stroke: fire ? 'url(#fs-fire)' : undefined, transitionDelay: `${i * 30}ms` } : undefined}
              />
            )
          })}
          {knob && <circle cx={knob[0]} cy={knob[1]} r="11" className="fs-knob" />}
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
