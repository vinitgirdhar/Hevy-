import { useEffect, useId, useState } from 'react'

export const APP_NAME = 'HEVY'

// the app icon ("Porcelain"): three rising bars on a tile. Same drawing as scripts/gen-icons.mjs.
// Colours come from CSS vars (.mark in styles.css), so it turns dark with the app theme.
const BARS = [
  { x: 16, y: 56, h: 24 },
  { x: 42, y: 40, h: 40 },
  { x: 68, y: 20, h: 60 },
]

const stop = (offset: number, v: string) => <stop offset={offset} style={{ stopColor: `var(--mk-${v})` }} />

/** The app icon as a rounded tile. `animate` grows the bars in one after another. */
export function LogoMark({ size = 96, animate = false }: { size?: number; animate?: boolean }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`mark ${animate ? 'animate' : ''}`} viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0.35" y2="1">
          {stop(0, 'bg0')}
          {stop(1, 'bg1')}
        </linearGradient>
        <linearGradient id={`${id}sh`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" style={{ stopOpacity: 'var(--mk-sheen)' }} />
          <stop offset="0.48" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {BARS.map((_, i) => (
          <linearGradient key={i} id={`${id}b${i}`} x1="0" y1="0" x2="0" y2="1">
            {stop(0, `b${i}a`)}
            {stop(1, `b${i}b`)}
          </linearGradient>
        ))}
        <filter id={`${id}ds`} x="-40%" y="-20%" width="180%" height="150%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="1.6" floodColor="#000" floodOpacity="0.25" />
        </filter>
        <filter id={`${id}gl`} x="-60%" y="-30%" width="220%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width="100" height="100" rx="22.5" fill={`url(#${id}bg)`} />
      <rect width="100" height="100" rx="22.5" fill={`url(#${id}sh)`} />
      <rect
        className="mark-bar"
        style={{ animationDelay: '0.43s', opacity: 'var(--mk-glow)' }}
        x="68"
        y="23"
        width="16"
        height="60"
        rx="5"
        fill="#ff5a0f"

        filter={`url(#${id}gl)`}
      />
      <g filter={`url(#${id}ds)`}>
        {BARS.map((b, i) => (
          <rect
            key={i}
            className="mark-bar"
            style={{ animationDelay: `${0.15 + i * 0.14}s` }}
            x={b.x}
            y={b.y}
            width="16"
            height={b.h}
            rx="5"
            fill={`url(#${id}b${i})`}
          />
        ))}
      </g>
    </svg>
  )
}

const HOLD_MS = 1500
const EXIT_MS = 500

/** Minimal launch: a single line draws itself into the mark, holds, then dissolves. Tap to skip. */
export function Boot({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false)
  useEffect(() => {
    const a = setTimeout(() => setOut(true), HOLD_MS)
    return () => clearTimeout(a)
  }, [])
  useEffect(() => {
    if (!out) return
    const b = setTimeout(onDone, EXIT_MS)
    return () => clearTimeout(b)
  }, [out, onDone])

  return (
    <div className={`boot ${out ? 'out' : ''}`} onClick={() => setOut(true)}>
      <div className="boot-inner">
        <LogoMark size={128} animate />
      </div>
    </div>
  )
}
