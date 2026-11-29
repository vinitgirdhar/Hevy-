import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ROUTINE_ICONS } from './RoutineIcon'
import { tick } from '../lib/haptics'
import type { RoutineIconName } from '../types'

const NAMES = Object.keys(ROUTINE_ICONS) as RoutineIconName[]
const N = NAMES.length
const STEP = 360 / N
const R = 120 // icon orbit radius (px): 16 icons × 40px leave a clear gap even at full magnification

/** Black or white icon, whichever reads better on the chip colour. */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#0b0b0b' : '#ffffff'
}
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const indexFor = (r: number) => ((Math.round(-r / STEP) % N) + N) % N
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

interface Props {
  value: RoutineIconName
  color: string
  onChange: (n: RoutineIconName) => void
  /** finger is on the ring (the editor holds off folding it away) */
  onGrab?: () => void
}

/**
 * Icon dial. The icon under the marker is live while you drag: it fills with colour, swells, shows big in the
 * middle and ticks (haptic) as each one passes. Let go and the ring coasts with your flick and clicks into place.
 */
export function IconRing({ value, color, onChange, onGrab }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [rot, setRotState] = useState(() => -Math.max(0, NAMES.indexOf(value)) * STEP)
  const rotRef = useRef(rot)
  const lastIdx = useRef(indexFor(rot))
  const anim = useRef(0)
  const drag = useRef<{ a: number; r: number; moved: boolean; samples: { t: number; r: number }[] } | null>(null)

  const setRot = (r: number) => {
    rotRef.current = r
    setRotState(r)
    const i = indexFor(r)
    if (i !== lastIdx.current) {
      lastIdx.current = i
      tick() // detent as each icon passes the marker
    }
  }
  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  // spin (ticking on the way) to a resting angle, then commit the icon there
  const settleTo = (target: number, ms = 420) => {
    cancelAnimationFrame(anim.current)
    const from = rotRef.current
    const t0 = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      setRot(from + (target - from) * easeOut(t))
      if (t < 1) anim.current = requestAnimationFrame(frame)
      else onChange(NAMES[indexFor(target)])
    }
    anim.current = requestAnimationFrame(frame)
  }

  const angleAt = (e: PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(anim.current) // catch a coasting ring
    onGrab?.()
    drag.current = { a: angleAt(e), r: rotRef.current, moved: false, samples: [] }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const delta = wrap(angleAt(e) - d.a)
    if (!d.moved && Math.abs(delta) < 3) return
    if (!d.moved) {
      d.moved = true
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // pointer already gone
      }
    }
    // re-base on every move so the ring keeps following past half a turn
    d.a = angleAt(e)
    d.r += delta
    setRot(d.r)
    const now = performance.now()
    d.samples = [...d.samples.filter((s) => now - s.t < 90), { t: now, r: d.r }]
  }
  const onUp = () => {
    const d = drag.current
    if (!d) return
    if (!d.moved) {
      drag.current = null
      return // a tap: the icon's own click handles it
    }
    const first = d.samples[0]
    const last = d.samples[d.samples.length - 1]
    const v = first && last && last.t > first.t ? (last.r - first.r) / (last.t - first.t) : 0 // deg per ms
    const coast = Math.max(-STEP * 5, Math.min(STEP * 5, v * 240)) // a flick carries on, capped
    const target = Math.round((rotRef.current + coast) / STEP) * STEP
    settleTo(target, 380 + Math.min(320, Math.abs(target - rotRef.current) * 4))
    setTimeout(() => (drag.current = null)) // swallow the click that follows a drag
  }

  const pick = (i: number) => {
    if (drag.current?.moved) return
    drag.current = null
    const target = -i * STEP
    settleTo(target + Math.round((rotRef.current - target) / 360) * 360) // the short way round
  }

  const live = indexFor(rot)
  const [Center, label] = ROUTINE_ICONS[NAMES[live]]
  return (
    <div className="icon-ring-wrap">
      <div ref={ref} className="icon-ring" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="ir-track" />
        <div className="ir-marker" style={{ background: color }} />
        <div className="ir-orbit" style={{ transform: `rotate(${rot}deg)` }}>
          {NAMES.map((n, i) => {
            const [Icon, name] = ROUTINE_ICONS[n]
            const a = i * STEP - 90
            const off = Math.abs(wrap(i * STEP + rot)) // degrees from the marker
            const near = Math.max(0, 1 - off / (STEP * 1.6))
            const on = i === live
            return (
              <button
                key={n}
                aria-label={name}
                aria-pressed={n === value}
                className={`ir-icon ${on ? 'on' : ''}`}
                style={{
                  ['--i' as string]: i,
                  transform: `rotate(${a}deg) translate(${R}px) rotate(${-a - rot}deg) scale(${0.9 + 0.3 * near})`,
                  opacity: 0.45 + 0.55 * Math.max(0, 1 - off / 150),
                  color: on ? inkOn(color) : undefined,
                  background: on ? color : undefined,
                  boxShadow: on ? `0 6px 16px color-mix(in srgb, ${color} 35%, transparent)` : undefined,
                }}
                onClick={() => pick(i)}
              >
                <Icon size={20} />
              </button>
            )
          })}
        </div>
        <div className="ir-center" style={{ background: `color-mix(in srgb, ${color} 12%, var(--surface))` }}>
          <Center key={live} size={46} color={color} className="ir-pop" />
        </div>
      </div>
      <div className="ir-label">
        <b key={live}>{label}</b>
        <span className="tiny">Drag the ring or tap an icon</span>
      </div>
    </div>
  )
}
