import { useRef } from 'react'
import { haptic } from './haptics'
import { useLiquidGlass } from './liquidGlass'
import { useSpringLens } from './springLens'

interface SegProps<T extends string> {
  value: T
  options: Array<[T, string]>
  onChange: (v: T) => void
  /** compact pill for the end of a row (cm | ft, kg | lb) */
  size?: 'md' | 'sm'
}

/**
 * Segmented control with a liquid-glass thumb, iOS 26 style.
 * - Tap a segment: the lens springs over to it.
 * - Press and hold anywhere: the lens swells under your finger. Slide and it follows continuously,
 *   hovering over each option (the label under it lights up, with a tick as you cross into it), stretching
 *   with your speed and rubber-banding past the ends. Let go and it settles on the option you're over.
 */
export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: SegProps<T>) {
  const n = options.length
  const sel = Math.max(
    0,
    options.findIndex(([v]) => v === value),
  )
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  useLiquidGlass(thumb, { saturate: 1.3, fallbackBlur: 0 })
  const { pressed, hover, handlers } = useSpringLens({
    count: n,
    index: sel,
    slot: () => thumb.current?.offsetWidth ?? 0,
    observe: track,
    at: (clientX) => {
      const r = track.current!.getBoundingClientRect()
      return (clientX - r.left) / (r.width / n) - 0.5
    },
    paint: ({ x, stretch }) => {
      if (thumb.current) thumb.current.style.transform = `translate3d(${x}px,0,0) scaleX(${stretch})`
    },
    onCross: haptic,
    onCommit: (i) => {
      const v = options[i][0]
      if (v !== value) onChange(v)
    },
  })

  return (
    <div
      ref={track}
      className={`seg seg-${size} ${pressed ? 'pressed' : ''}`}
      role="radiogroup"
      style={{ ['--n' as string]: n }}
      {...handlers}
      onPointerDown={(e) => {
        haptic()
        handlers.onPointerDown(e)
      }}
    >
      <span ref={thumb} className="seg-thumb" aria-hidden />
      {options.map(([v, label], i) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={i === sel}
          className={`${i === sel && !pressed ? 'on' : ''} ${pressed && i === hover ? 'over' : ''}`}
          // the track handles the pointer; keyboard users still get a working button
          onClick={(e) => e.detail === 0 && onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
