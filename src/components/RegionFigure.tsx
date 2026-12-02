import type { MuscleId } from '../types'
import type { RegionShare } from '../brain/regions'

/**
 * A muscle drawn as its parts, each lit by how much of your work it gets (brightest = most).
 * Symmetric parts are drawn on both sides of the body.
 */
const SHAPES: Partial<Record<MuscleId, Record<string, string[]>>> = {
  chest: {
    upper: ['M100 34 C72 24 44 30 30 52 L100 60 Z', 'M100 34 C128 24 156 30 170 52 L100 60 Z'],
    mid: ['M30 54 L100 62 L100 98 C72 100 44 92 28 78 Z', 'M170 54 L100 62 L100 98 C128 100 156 92 172 78 Z'],
    lower: ['M29 80 C44 95 72 103 100 101 L100 120 C72 122 46 112 35 99 Z', 'M171 80 C156 95 128 103 100 101 L100 120 C128 122 154 112 165 99 Z'],
  },
  // the deltoid seen from the side: a cap of three heads over the arm
  deltoids: {
    front: ['M100 108 L38 96 C40 66 58 42 82 32 Z'],
    side: ['M100 108 L84 30 C95 26 105 26 116 30 Z'],
    rear: ['M100 108 L118 32 C142 42 160 66 162 96 Z'],
  },
  'upper-back': {
    mid: ['M100 30 L132 48 L124 92 L100 108 L76 92 L68 48 Z'],
    lats: [
      'M66 50 L74 94 L100 112 L96 132 C70 128 48 104 36 70 C44 60 54 54 66 50 Z',
      'M134 50 L126 94 L100 112 L104 132 C130 128 152 104 164 70 C156 60 146 54 134 50 Z',
    ],
  },
  abs: {
    upper: ['M70 28 h27 v24 h-27 Z', 'M103 28 h27 v24 h-27 Z', 'M70 56 h27 v24 h-27 Z', 'M103 56 h27 v24 h-27 Z'],
    lower: ['M70 84 h27 v22 h-27 Z', 'M103 84 h27 v22 h-27 Z', 'M72 110 h25 v12 C88 132 80 136 72 130 Z', 'M103 110 h25 v20 C120 136 112 132 103 122 Z'],
  },
}
// a faint outline of the body around the muscle, so it reads as chest / shoulder / back / belly
const FRAME: Partial<Record<MuscleId, string>> = {
  chest: 'M84 4 h32 v14 C142 20 176 26 190 48 L184 148 H16 L10 48 C24 26 58 20 84 18 Z',
  deltoids: 'M86 108 h28 v40 h-28 Z M100 108 L30 100 C34 60 60 30 100 22 C140 30 166 60 170 100 Z',
  'upper-back': 'M84 4 h32 v14 C142 20 176 26 190 48 L184 148 H16 L10 48 C24 26 58 20 84 18 Z',
  abs: 'M60 18 C80 10 120 10 140 18 L146 120 C140 140 120 148 100 148 C80 148 60 140 54 120 Z',
}

export function RegionFigure({ muscle, shares, color }: { muscle: MuscleId; shares: RegionShare[]; color: string }) {
  const shapes = SHAPES[muscle]
  if (!shapes) return null
  const top = Math.max(0.0001, ...shares.map((s) => s.share))
  return (
    <svg className="rg-fig" viewBox="0 0 200 150" aria-hidden>
      {FRAME[muscle] && <path d={FRAME[muscle]} className="rg-frame" />}
      {shares.map((s, i) =>
        (shapes[s.id] ?? []).map((d, k) => (
          <path
            key={`${s.id}-${k}`}
            d={d}
            fill={s.share ? color : 'var(--surface-3)'}
            fillOpacity={s.share ? 0.14 + 0.86 * Math.pow(s.share / top, 1.6) : 1}
            className="rg-part"
            style={{ animationDelay: `${i * 90}ms` }}
          />
        )),
      )}
    </svg>
  )
}
