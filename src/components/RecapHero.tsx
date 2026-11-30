import { useRef, useState, type PointerEvent } from 'react'
import type { Exercise, Session, SetEntry } from '../types'
import type { RecapRing, WorkoutRecap } from '../brain/recap'
import { load } from '../brain/bodyweight'
import { fmtNum, fmtSet } from '../lib/format'
import { fmtVolume } from '../lib/units'
import { haptic, tick } from '../lib/haptics'

interface Bar {
  set: SetEntry
  exercise: string
  /** set number within its exercise (warm-ups not counted) */
  n: number
  work: number
  group: number
}

export function Delta({ r }: { r: RecapRing }) {
  if (r.ratio === null) return <span className="recap-delta first">First time</span>
  const d = Math.round((r.ratio - 1) * 100)
  return (
    <span className={`recap-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d === 0 ? 'Same as last' : `${d > 0 ? '↑' : '↓'} ${Math.abs(d)}% vs last`}</span>
  )
}

interface Props {
  s: Session
  recap: WorkoutRecap
  exMap: Record<string, Exercise | undefined>
}

/**
 * Summary hero: total volume over the workout's rhythm (one bar per set, in order, grouped by exercise;
 * taller = more work). Touch and slide across the bars: the header turns into that set's details, the bar
 * lights up and the rest dim. Let go and it eases straight back to the total.
 */
export function RecapHero({ s, recap, exMap }: Props) {
  const bars: Bar[] = []
  s.exercises.forEach((e, gi) => {
    let n = 0
    for (const set of e.sets) {
      if (!set.done) continue
      if (!set.warmup) n++
      bars.push({ set, exercise: exMap[e.exerciseId]?.name ?? 'Exercise', n, work: load(set) > 0 ? load(set) * set.reps : set.reps, group: gi })
    }
  })
  const max = Math.max(1, ...bars.map((b) => b.work))
  const groups = [...new Set(bars.map((b) => b.group))]

  const [sel, setSel] = useState<number | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const centers = useRef<number[]>([])
  const held = useRef(false)
  const last = useRef<number | null>(null)

  const pick = (clientX: number) => {
    const cs = centers.current
    let best = 0
    for (let i = 1; i < cs.length; i++) if (Math.abs(cs[i] - clientX) < Math.abs(cs[best] - clientX)) best = i
    if (best === last.current) return
    if (last.current !== null) tick() // a click per bar as the finger crosses it (Android vibrates, iOS ignores)
    last.current = best
    setSel(best)
  }
  const down = (e: PointerEvent) => {
    held.current = true
    haptic() // light tap as the finger lands
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) // keep scrubbing past the chart edges
    } catch {
      // released already; the tap still shows that bar
    }
    centers.current = [...(wrap.current?.querySelectorAll<HTMLElement>('.rhythm-bar') ?? [])].map((el) => {
      const r = el.getBoundingClientRect()
      return r.left + r.width / 2
    })
    pick(e.clientX)
  }
  const move = (e: PointerEvent) => {
    if (!held.current) return
    pick(e.clientX)
  }
  // finger up (or the page took the touch for a scroll): cross-fade straight back to the total
  const up = () => {
    held.current = false
    last.current = null
    setSel(null)
  }

  const b = sel !== null ? bars[sel] : null
  return (
    <div className="card recap-hero">
      <div className={`recap-hero-top ${b ? 'scrub' : ''}`}>
        <div className="hero-face total">
          <span className="recap-k">Total volume</span>
          <b className="recap-big num">{fmtVolume(recap.volume.value)}</b>
        </div>
        <div className="hero-face total-delta">
          <Delta r={recap.volume} />
        </div>
        {/* the set under your finger */}
        <div className="hero-face detail" aria-live="polite">
          {b && (
            <>
              <span className="recap-k">
                {b.exercise} · {b.set.warmup ? 'Warm-up' : `Set ${b.n}`}
                {b.set.id === recap.best?.set.id && <em> · Top set</em>}
              </span>
              <b className="recap-big num">{fmtSet(b.set)}</b>
              <span className="tiny num">{load(b.set) > 0 ? `${fmtVolume(b.work)} moved` : `${fmtNum(b.set.reps)} reps`}</span>
            </>
          )}
        </div>
      </div>

      <div
        ref={wrap}
        className={`rhythm ${b ? 'scrubbing' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      >
        {groups.map((g) => (
          <div key={g} className="rhythm-group">
            {bars.map((x, i) =>
              x.group !== g ? null : (
                <span
                  key={x.set.id}
                  className={`rhythm-bar ${x.set.warmup ? 'warm' : ''} ${x.set.id === recap.best?.set.id ? 'top' : ''} ${i === sel ? 'sel' : ''}`}
                  style={{ ['--h' as string]: Math.max(0.08, x.work / max), animationDelay: `${120 + i * 22}ms` }}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <p className={`rhythm-hint tiny ${b ? 'hide' : ''}`}>Each bar is a set · touch and slide to explore</p>

      <div className="recap-hero-foot">
        <div>
          <b className="num">{recap.sets.value}</b>
          <span>sets</span>
          <Delta r={recap.sets} />
        </div>
        <div>
          <b className="num">{recap.reps.value}</b>
          <span>reps</span>
          <Delta r={recap.reps} />
        </div>
        <div>
          <b className="num">{groups.length}</b>
          <span>exercises</span>
        </div>
      </div>
    </div>
  )
}
