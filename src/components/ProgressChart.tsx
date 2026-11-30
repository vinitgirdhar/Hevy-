import { useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ProgressPoint } from '../brain/progress'
import { fmtDate } from '../lib/format'
import { tick } from '../lib/haptics'

const W = 320
const H = 170
const PAD = { l: 38, r: 10, t: 12, b: 24 }

/** 3 round gridline values covering [lo, hi]. */
function niceTicks(lo: number, hi: number): number[] {
  if (hi <= lo) hi = lo + 1
  const raw = (hi - lo) / 2
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? raw
  const start = Math.floor(lo / step) * step
  return [start, start + step, start + 2 * step]
}

interface Props {
  points: ProgressPoint[]
  /** value → short label for the axis, e.g. "60" */
  axis: (v: number) => string
  /** called with the point under the finger while scrubbing (undefined on release) */
  onScrub?: (p: ProgressPoint | undefined) => void
}

/**
 * Progress line: one dot per training day on a real time axis, three round gridlines, draws itself in.
 * Press and slide to read any day (the headline above follows the finger), with a tick per point.
 */
export function ProgressChart({ points, axis, onScrub }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [active, setActive] = useState<number>()

  const geo = useMemo(() => {
    const vs = points.map((p) => p.v)
    const lo = Math.min(...vs)
    const hi = Math.max(...vs)
    const pad = (hi - lo || hi || 1) * 0.15
    const ticks = niceTicks(Math.max(0, lo - pad), hi + pad)
    const yMin = ticks[0]
    const yMax = Math.max(ticks[2], hi)
    const t0 = points[0]?.t ?? 0
    const t1 = points[points.length - 1]?.t ?? 1
    const x = (t: number) => (t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r))
    const y = (v: number) => PAD.t + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - PAD.t - PAD.b)
    const xy = points.map((p) => [x(p.t), y(p.v)] as const)
    const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ')
    const area = xy.length ? `${line} L${xy[xy.length - 1][0].toFixed(1)},${H - PAD.b} L${xy[0][0].toFixed(1)},${H - PAD.b} Z` : ''
    const labels = t1 === t0 ? [t0] : [t0, t0 + (t1 - t0) / 2, t1]
    return { ticks, y, x, xy, line, area, labels }
  }, [points])

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = ref.current!.getBoundingClientRect()
    const vx = ((e.clientX - r.left) / r.width) * W
    let best = 0
    geo.xy.forEach(([px], i) => Math.abs(px - vx) < Math.abs(geo.xy[best][0] - vx) && (best = i))
    if (best !== active) {
      tick()
      setActive(best)
      onScrub?.(points[best])
    }
  }
  const end = () => {
    setActive(undefined)
    onScrub?.(undefined)
  }

  if (!points.length) return null
  const a = active !== undefined ? geo.xy[active] : undefined
  const last = geo.xy[geo.xy.length - 1]

  return (
    <svg
      ref={ref}
      className="pchart"
      viewBox={`0 0 ${W} ${H}`}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // released already: a plain tap still reads the nearest point
        }
        pick(e)
      }}
      onPointerMove={(e) => e.buttons && pick(e)}
      onPointerUp={end}
      onPointerCancel={end}
      role="img"
    >
      <defs>
        <linearGradient id="pchart-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {geo.ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={W - PAD.r} y1={geo.y(v)} y2={geo.y(v)} className="grid" />
          <text x={PAD.l - 8} y={geo.y(v) + 4} textAnchor="end" className="ylab">
            {axis(v)}
          </text>
        </g>
      ))}
      {geo.labels.map((t, i) => (
        <text key={i} x={geo.x(t)} y={H - 6} textAnchor={geo.labels.length === 1 ? 'middle' : i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} className="xlab">
          {fmtDate(t, { day: 'numeric', month: 'short' })}
        </text>
      ))}
      {/* keyed so a new metric or range draws in fresh */}
      <g key={geo.line}>
        <path d={geo.area} fill="url(#pchart-fill)" className="area" />
        <path d={geo.line} className="line" pathLength={1} />
        {points.length <= 40 && geo.xy.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={2.6} className="dot" />)}
      </g>
      {a ? (
        <>
          <line x1={a[0]} x2={a[0]} y1={PAD.t - 4} y2={H - PAD.b} className="guide" />
          <circle cx={a[0]} cy={a[1]} r={6} className="hot" />
        </>
      ) : (
        last && <circle cx={last[0]} cy={last[1]} r={5} className="hot" />
      )}
    </svg>
  )
}
