import Body, { type ExtendedBodyPart, type Slug } from 'react-muscle-highlighter'
import type { MuscleStatus } from '../brain/recovery'
import { MUSCLES } from '../brain/muscles'
import type { MuscleId } from '../types'
import { hexRgb } from '../theme'
import { useStore } from '../store'
import { useMemo, useRef } from 'react'
import { useMuscleDetail } from './muscleDetail'

const ALL_SLUGS: Slug[] = [
  'abs',
  'adductors',
  'ankles',
  'biceps',
  'calves',
  'chest',
  'deltoids',
  'feet',
  'forearm',
  'gluteal',
  'hamstring',
  'hands',
  'hair',
  'head',
  'knees',
  'lower-back',
  'neck',
  'obliques',
  'quadriceps',
  'tibialis',
  'trapezius',
  'triceps',
  'upper-back',
]

export type MapMode = 'freshness' | 'volume' | 'load'

// SVG presentation attributes can't resolve var(), so read the token's current value.
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** Smooth red → orange → green by freshness %. */
export function freshColor(pct: number): string {
  const stops: Array<[number, [number, number, number]]> = [
    [0, [255, 69, 72]],
    [50, [255, 176, 32]],
    [80, [74, 222, 128]],
    [100, [52, 211, 120]],
  ]
  const p = Math.max(0, Math.min(100, pct))
  let i = 0
  while (i < stops.length - 2 && p > stops[i + 1][0]) i++
  const [p0, c0] = stops[i]
  const [p1, c1] = stops[i + 1]
  const t = (p - p0) / (p1 - p0)
  const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * t))
  return `rgb(${c.join(',')})`
}

export const STATE_COLOR = { recovered: 'var(--good)', fatigued: 'var(--warn)', depleted: 'var(--bad)', fresh: 'var(--text-3)' }
export const STATE_LABEL = { recovered: 'Recovered', fatigued: 'Fatigued', depleted: 'Depleted', fresh: 'Fresh' }

export function muscleColor(s: MuscleStatus, mode: MapMode, maxLoad: number): string | undefined {
  if (mode === 'freshness') return s.state === 'fresh' ? undefined : freshColor(s.pct)
  const v = mode === 'volume' ? Math.min(1, s.weeklySets / 16) : maxLoad ? s.weeklyLoad / maxLoad : 0
  if (v <= 0) return undefined
  return `rgba(${hexRgb(cssVar('--accent'))},${(0.25 + 0.75 * v).toFixed(2)})`
}

interface Props {
  statuses: MuscleStatus[]
  mode: MapMode
  visible?: (s: MuscleStatus) => boolean
  onPick?: (id: MuscleId) => void
}

export function BodyMap({ statuses, mode, visible = () => true, onPick }: Props) {
  const { bodyModel } = useStore((s) => s.profile)
  useStore((s) => s.profile.accentHex ?? s.profile.accent) // re-render on accent change
  const maxLoad = Math.max(...statuses.map((s) => s.weeklyLoad))
  const fill = cssVar('--body-fill')
  const lit = new Map(statuses.filter(visible).map((s) => [s.id as Slug, muscleColor(s, mode, maxLoad)]))
  // The library's asset parts carry their own grey, so every slug gets an explicit colour.
  const joint = cssVar('--body-joint')
  const data: ExtendedBodyPart[] = ALL_SLUGS.map((slug) => ({ slug, color: lit.get(slug) ?? (slug in MUSCLES ? fill : joint) }))
  const press = (b: ExtendedBodyPart) => b.slug && b.slug in MUSCLES && onPick?.(b.slug as MuscleId)
  // thin strokes in the stage colour carve visible separations between muscles
  const common = { data, gender: bodyModel, border: 'none', defaultStroke: cssVar('--body-line'), defaultStrokeWidth: 4, onBodyPartPress: press } as const
  const ref = useRef<HTMLDivElement>(null)
  useMuscleDetail(ref, [bodyModel, statuses, mode])
  return (
    <div className="bodymap" ref={ref}>
      <div className="fig">
        <Body {...common} side="front" />
      </div>
      <div className="fig">
        <Body {...common} side="back" />
      </div>
    </div>
  )
}

const MINI_W = 120
// Where each muscle sits on the silhouette (fraction of width, height) so the thumbnail can zoom onto it.
const FOCUS: Record<MuscleId, [number, number]> = {
  chest: [0.5, 0.2],
  deltoids: [0.3, 0.18],
  triceps: [0.28, 0.25],
  'upper-back': [0.5, 0.22],
  trapezius: [0.5, 0.15],
  biceps: [0.28, 0.25],
  forearm: [0.22, 0.35],
  'lower-back': [0.5, 0.33],
  quadriceps: [0.5, 0.55],
  hamstring: [0.5, 0.6],
  gluteal: [0.5, 0.44],
  adductors: [0.5, 0.52],
  calves: [0.5, 0.77],
  abs: [0.5, 0.3],
  obliques: [0.5, 0.3],
}

/** Thumbnail zoomed onto one lit muscle, for list rows. */
export function MiniBody({ status, mode }: { status: MuscleStatus; mode: MapMode }) {
  const { bodyModel } = useStore((s) => s.profile)
  useStore((s) => s.profile.accentHex ?? s.profile.accent)
  const color = muscleColor(status, mode, status.weeklyLoad || 1) ?? cssVar('--text-3')
  const [fx, fy] = FOCUS[status.id]
  const ref = useRef<HTMLDivElement>(null)
  const only = useMemo(() => new Set([status.id]), [status.id])
  useMuscleDetail(ref, [bodyModel, status.id, color], only)
  return (
    <div className="mini-body" ref={ref}>
      <div style={{ transform: `translate(${22 - fx * MINI_W}px, ${26 - fy * MINI_W * 2}px)`, width: MINI_W }}>
        <Body
          data={ALL_SLUGS.map((slug) => ({ slug, color: slug === status.id ? color : cssVar('--surface-3') }))}
          gender={bodyModel}
          side={MUSCLES[status.id].side}
          border="none"
          defaultStroke={cssVar('--surface')}
          defaultStrokeWidth={6}
        />
      </div>
    </div>
  )
}

export function Bars5({ status }: { status: MuscleStatus }) {
  const filled = status.state === 'fresh' ? 5 : Math.max(1, Math.ceil(status.pct / 20))
  const color = status.state === 'fresh' ? 'var(--text-3)' : STATE_COLOR[status.state]
  return (
    <div className="bars5">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} style={i < filled ? { background: color, opacity: i === filled - 1 ? 1 : 0.55 } : undefined} />
      ))}
    </div>
  )
}

/** Tappable front/back figure for choosing what an exercise trains: picked muscles solid, helpers faint. */
export function MusclePickerMap({ picked, helpers, onToggle }: { picked: MuscleId[]; helpers: MuscleId[]; onToggle: (m: MuscleId) => void }) {
  const { bodyModel } = useStore((s) => s.profile)
  useStore((s) => s.profile.accentHex ?? s.profile.accent)
  const accent = hexRgb(cssVar('--accent'))
  const fill = cssVar('--body-fill')
  const joint = cssVar('--body-joint')
  const colour = (slug: Slug) => {
    if (picked.includes(slug as MuscleId)) return `rgb(${accent})`
    if (helpers.includes(slug as MuscleId)) return `rgba(${accent},0.32)`
    return slug in MUSCLES ? fill : joint
  }
  const data: ExtendedBodyPart[] = ALL_SLUGS.map((slug) => ({ slug, color: colour(slug) }))
  const press = (b: ExtendedBodyPart) => b.slug && b.slug in MUSCLES && onToggle(b.slug as MuscleId)
  const common = { data, gender: bodyModel, border: 'none', defaultStroke: cssVar('--body-line'), defaultStrokeWidth: 4, onBodyPartPress: press } as const
  const ref = useRef<HTMLDivElement>(null)
  useMuscleDetail(ref, [bodyModel, picked, helpers])
  return (
    <div className="bodymap picker-map" ref={ref}>
      <div className="fig">
        <Body {...common} side="front" />
        <span className="tiny">Front</span>
      </div>
      <div className="fig">
        <Body {...common} side="back" />
        <span className="tiny">Back</span>
      </div>
    </div>
  )
}

/** List thumbnail for an exercise: the figure zoomed onto its main muscle, prime movers lit, helpers faint. */
export function ExerciseThumb({ exercise }: { exercise?: { primary: MuscleId[]; secondary: MuscleId[] } }) {
  const { bodyModel } = useStore((s) => s.profile)
  useStore((s) => s.profile.accentHex ?? s.profile.accent)
  const main = exercise?.primary[0]
  const ref = useRef<HTMLDivElement>(null)
  const lit = [...(exercise?.primary ?? []), ...(exercise?.secondary ?? [])].join(',')
  const only = useMemo(() => new Set(lit.split(',').filter(Boolean)), [lit])
  useMuscleDetail(ref, [bodyModel, lit], only)
  if (!exercise || !main) return <span className="mini-body thumb-empty" />
  const accent = hexRgb(cssVar('--accent'))
  const base = cssVar('--surface-3')
  const colour = (slug: Slug) =>
    exercise.primary.includes(slug as MuscleId) ? `rgb(${accent})` : exercise.secondary.includes(slug as MuscleId) ? `rgba(${accent},0.35)` : base
  const [fx, fy] = FOCUS[main]
  return (
    <div className="mini-body" ref={ref}>
      <div style={{ transform: `translate(${22 - fx * MINI_W}px, ${26 - fy * MINI_W * 2}px)`, width: MINI_W }}>
        <Body
          data={ALL_SLUGS.map((slug) => ({ slug, color: colour(slug) }))}
          gender={bodyModel}
          side={MUSCLES[main].side}
          border="none"
          defaultStroke={cssVar('--surface')}
          defaultStrokeWidth={6}
        />
      </div>
    </div>
  )
}
