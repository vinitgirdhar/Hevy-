import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, TrendingDown, TrendingUp } from 'lucide-react'
import { ProgressChart } from './ProgressChart'
import { PROGRESS_METRICS, availableMetrics, progressSeries, type ProgressMetric, type ProgressPoint, type ProgressRange } from '../brain/progress'
import type { DayGroup } from '../brain/history'
import { fmtDate, fmtNum } from '../lib/format'
import { haptic } from '../lib/haptics'
import { toShown, weightUnit } from '../lib/units'

const RANGES: Array<[ProgressRange, string]> = [
  ['3m', '3M'],
  ['6m', '6M'],
  ['1y', '1Y'],
  ['all', 'All'],
]

const compact = (n: number) => (n >= 10000 ? `${fmtNum(Math.round(n / 100) / 10)}k` : fmtNum(Math.round(n)))

/** Value with its unit, for the headline. */
function fmtValue(m: ProgressMetric, kg: number): [string, string] {
  const kind = PROGRESS_METRICS.find((x) => x.id === m)!.kind
  if (kind === 'count') return [fmtNum(Math.round(kg)), 'reps']
  const shown = toShown(kg)
  return [kind === 'weight' ? fmtNum(Math.round(shown * 10) / 10) : Math.round(shown).toLocaleString('en-US'), weightUnit()]
}

/**
 * Exercise progress card: big value + date, a line chart you can scrub, a time range and metric chips
 * (heaviest weight, one rep max, best set volume, session volume, total reps).
 */
export function ExerciseProgress({ days, initial = 'e1rm' }: { days: DayGroup[]; initial?: ProgressMetric }) {
  const metrics = useMemo(() => availableMetrics(days), [days])
  const [metric, setMetric] = useState<ProgressMetric>(metrics.includes(initial) ? initial : (metrics[0] ?? 'heaviest'))
  const [range, setRange] = useState<ProgressRange>('3m')
  const [scrub, setScrub] = useState<ProgressPoint>()
  const [menu, setMenu] = useState(false)
  const now = useMemo(() => Date.now(), [])
  const series = useMemo(() => progressSeries(days, metric, range, now), [days, metric, range, now])
  // nothing in the last few months: show everything rather than an empty chart
  const shown = series.length ? series : progressSeries(days, metric, 'all', now)

  if (!metrics.length || !shown.length) return <div className="empty">Progress charts appear after your first sets.</div>

  const p = scrub ?? shown[shown.length - 1]
  const [value, unit] = fmtValue(metric, p.v)
  const first = shown[0].v
  const change = first ? (shown[shown.length - 1].v - first) / first : 0
  const kind = PROGRESS_METRICS.find((x) => x.id === metric)!.kind

  return (
    <div className="card prog">
      <div className="prog-head">
        <div>
          {/* iOS pull-down menu: the metric's name is the button */}
          <div className="prog-metric">
            <button
              className="prog-metric-btn"
              aria-haspopup="menu"
              aria-expanded={menu}
              disabled={metrics.length < 2}
              onClick={() => {
                haptic()
                setMenu(!menu)
              }}
            >
              {PROGRESS_METRICS.find((x) => x.id === metric)!.label}
              {metrics.length > 1 && <ChevronsUpDown size={14} />}
            </button>
            {menu && (
              <>
                <div className="prog-menu-scrim" onClick={() => setMenu(false)} />
                <div className="prog-menu glass" role="menu">
                  {PROGRESS_METRICS.filter((x) => metrics.includes(x.id)).map((x) => (
                    <button
                      key={x.id}
                      role="menuitemradio"
                      aria-checked={x.id === metric}
                      onClick={() => {
                        if (x.id !== metric) haptic()
                        setMetric(x.id)
                        setMenu(false)
                      }}
                    >
                      <span className="tick">{x.id === metric && <Check size={16} strokeWidth={2.6} />}</span>
                      {x.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="prog-value num">
            {value} <small>{unit}</small>
          </div>
          <div className="prog-date">
            {fmtDate(p.t, { day: 'numeric', month: 'short', year: 'numeric' })}
            {!scrub && shown.length > 1 && Math.abs(change) >= 0.005 && (
              <span className={`prog-delta ${change > 0 ? 'up' : 'down'}`}>
                {change > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {change > 0 ? '+' : ''}
                {Math.round(change * 100)}%
              </span>
            )}
          </div>
        </div>
        <div className="prog-range" role="radiogroup" aria-label="Time range">
          {RANGES.map(([r, label]) => (
            <button
              key={r}
              role="radio"
              aria-checked={r === range}
              className={r === range ? 'on' : ''}
              onClick={() => {
                if (r === range) return
                haptic()
                setRange(r)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ProgressChart
        points={shown}
        onScrub={setScrub}
        axis={(v) => (kind === 'count' ? String(Math.round(v)) : kind === 'volume' ? compact(toShown(v)) : fmtNum(Math.round(toShown(v))))}
      />
    </div>
  )
}
