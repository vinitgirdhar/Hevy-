import type { SeriesPoint } from '../brain/stats'

/** `fit` scales to the points' own range (shows a 10% strength gain), instead of from zero (totals). */
export function Sparkline({ points, height = 70, fit = false }: { points: number[]; height?: number; fit?: boolean }) {
  const w = 160
  const max = Math.max(1, ...points)
  const min = fit ? Math.min(...points) : 0
  const span = max - min || 1
  const step = points.length > 1 ? w / (points.length - 1) : w
  const xy = points.map((v, i) => [i * step, height - 6 - ((v - min) / span) * (height - 14)] as const)
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = xy[xy.length - 1] ?? [0, height]
  return (
    <svg viewBox={`-4 0 ${w + 8} ${height}`} width="100%" height={height} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
      <path d={`${d} L${lx},${height} L0,${height} Z`} fill="var(--accent-soft)" />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function Bars({ data, label }: { data: SeriesPoint[]; label: (p: SeriesPoint) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="chart-bars">
      {data.map((p, i) => (
        <div key={p.start} className={`b ${i === data.length - 1 ? 'last' : ''}`}>
          <i style={{ height: `${(p.value / max) * 100}%` }} />
          <span>{label(p)}</span>
        </div>
      ))}
    </div>
  )
}
