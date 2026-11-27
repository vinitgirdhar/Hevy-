import { useRef, useState, type PointerEvent } from 'react'
import { ROUTINE_ICONS } from './RoutineIcon'
import { haptic } from '../lib/haptics'
import type { RoutineIconName } from '../types'

const NAMES = Object.keys(ROUTINE_ICONS) as RoutineIconName[]
const STEP = 360 / NAMES.length
const R = 118 // icon orbit radius (px)

/** Black or white icon, whichever reads better on the chip colour. */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#0b0b0b' : '#ffffff'
}

interface Props {
  value: RoutineIconName
  color: string
  onChange: (n: RoutineIconName) => void
}

/**
 * Icon dial: icons orbit a ring, the chosen one snaps under the marker at the top and shows big in the middle.
 * Tap an icon to spin to it, or drag around the ring to scroll through them.
 */
export function IconRing({ value, color, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const sel = Math.max(0, NAMES.indexOf(value))
  const [rot, setRot] = useState(-sel * STEP) // ring rotation in degrees
  const drag = useRef<{ a: number; r: number; moved: boolean; last: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const angleAt = (e: PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI
  }
  // nearest equivalent rotation so the ring always spins the short way round
  const spinTo = (i: number) => {
    const target = -i * STEP
    const turns = Math.round((rot - target) / 360)
    setRot(target + turns * 360)
  }
  const indexFor = (r: number) => ((Math.round(-r / STEP) % NAMES.length) + NAMES.length) % NAMES.length

  const pick = (i: number) => {
    if (i !== sel) haptic()
    spinTo(i)
    onChange(NAMES[i])
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { a: angleAt(e), r: rot, moved: false, last: sel }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    let delta = angleAt(e) - d.a
    if (delta > 180) delta -= 360
    if (delta < -180) delta += 360
    if (!d.moved && Math.abs(delta) < 4) return
    if (!d.moved) {
      d.moved = true
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const r = d.r + delta
    setRot(r)
    const i = indexFor(r)
    if (i !== d.last) {
      d.last = i
      haptic() // detent tick as icons pass the marker
    }
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (!d?.moved) return
    const i = indexFor(rot)
    setRot(Math.round(rot / STEP) * STEP)
    onChange(NAMES[i])
  }

  const Center = ROUTINE_ICONS[value]
  return (
    <div className="icon-ring-wrap">
      <div ref={ref} className="icon-ring" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="ir-track" />
        <div key={value} className="ir-marker" style={{ background: color }} />
        <div className={`ir-orbit ${dragging ? 'dragging' : ''}`} style={{ transform: `rotate(${rot}deg)` }}>
          {NAMES.map((n, i) => {
            const Icon = ROUTINE_ICONS[n]
            const a = i * STEP - 90
            const on = n === value
            return (
              <button
                key={n}
                aria-label={n}
                className={`ir-icon ${on ? 'on' : ''}`}
                style={{
                  ['--i' as string]: i,
                  ['--c' as string]: color,
                  transform: `rotate(${a}deg) translate(${R}px) rotate(${-a - rot}deg) scale(${on ? 1.12 : 1})`,
                  // selected: solid colour chip with a soft drop shadow, no glow or outline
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
        <div className="ir-center" style={{ ['--c' as string]: color, background: `color-mix(in srgb, ${color} 12%, var(--surface))` }}>
          <Center key={value} size={46} color={color} className="ir-pop" />
        </div>
      </div>
      <div className="tiny" style={{ textAlign: 'center', marginTop: 6 }}>
        <b style={{ textTransform: 'capitalize', color: 'var(--text)' }}>{value}</b> · drag the ring or tap an icon
      </div>
    </div>
  )
}
