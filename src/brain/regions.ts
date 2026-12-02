import type { Exercise, MuscleId, Session } from '../types'

/**
 * Some muscles have parts that different exercises load differently: incline pressing hits the upper chest,
 * lateral raises the side delts, pulldowns the lats. These rules read the exercise name (no database of
 * heads exists for every lift) and split each set between the parts, so the muscle page can show which part
 * you train and which you neglect.
 */

export interface Region {
  id: string
  name: string
}
export const REGIONS: Partial<Record<MuscleId, Region[]>> = {
  chest: [
    { id: 'upper', name: 'Upper chest' },
    { id: 'mid', name: 'Middle chest' },
    { id: 'lower', name: 'Lower chest' },
  ],
  deltoids: [
    { id: 'front', name: 'Front delts' },
    { id: 'side', name: 'Side delts' },
    { id: 'rear', name: 'Rear delts' },
  ],
  'upper-back': [
    { id: 'lats', name: 'Lats' },
    { id: 'mid', name: 'Mid back' },
  ],
  abs: [
    { id: 'upper', name: 'Upper abs' },
    { id: 'lower', name: 'Lower abs' },
  ],
}

type Split = Record<string, number>
const n = (e: Pick<Exercise, 'name'>) => ` ${e.name.toLowerCase().replace(/[-_]/g, ' ')} `

/** How one exercise's work on `muscle` divides between its parts (weights add to 1); null if it has none. */
export function regionSplit(muscle: MuscleId, e: Pick<Exercise, 'name'>): Split | null {
  const x = n(e)
  switch (muscle) {
    case 'chest':
      // hands up / body down shifts the work: an incline push-up is a lower-chest move, a decline push-up an upper one
      if (/decline push ?ups?/.test(x)) return { upper: 0.7, mid: 0.3 }
      if (/incline push ?ups?|high to low|decline|dips?\b/.test(x)) return { lower: 0.7, mid: 0.3 }
      if (/incline|low to high|reverse grip bench|landmine press/.test(x)) return { upper: 0.7, mid: 0.3 }
      return { mid: 0.6, upper: 0.2, lower: 0.2 }
    case 'deltoids':
      if (/rear|face pull|reverse (pec|fly)|pull apart/.test(x)) return { rear: 0.85, side: 0.15 }
      if (/lateral|upright row|\by raise|side raise/.test(x)) return { side: 0.85, front: 0.15 }
      if (/front raise|plate raise/.test(x)) return { front: 0.9, side: 0.1 }
      if (/press|push ?press|arnold|military|thruster|jerk/.test(x)) return { front: 0.7, side: 0.3 }
      if (/row|pull/.test(x)) return { rear: 0.7, side: 0.3 }
      return { front: 0.7, side: 0.3 } // pressing helpers (bench, dips, push-ups)
    case 'upper-back':
      if (/pulldown|pull ?ups?|chin ?ups?|pullover|straight arm|\blat\b|muscle up/.test(x)) return { lats: 0.75, mid: 0.25 }
      if (/face pull|reverse fly|rear delt|pull apart|shrug/.test(x)) return { mid: 0.9, lats: 0.1 }
      if (/row/.test(x)) return { mid: 0.6, lats: 0.4 }
      return { lats: 0.5, mid: 0.5 }
    case 'abs':
      if (/leg raise|knee raise|reverse crunch|flutter|mountain|scissor|toes to bar|hanging/.test(x)) return { lower: 0.8, upper: 0.2 }
      if (/crunch|sit ?ups?|v ?ups?/.test(x)) return { upper: 0.75, lower: 0.25 }
      return { upper: 0.5, lower: 0.5 } // planks, ab wheel, dead bugs: the whole wall
    default:
      return null
  }
}

export interface RegionShare {
  id: string
  name: string
  /** hard sets that landed on this part (helpers count half) */
  sets: number
  /** share of the muscle's work, 0..1 */
  share: number
}

/** Split the last `days` of hard sets on `muscle` between its parts. Null for muscles without parts. */
export function regionShares(
  muscle: MuscleId,
  sessions: Session[],
  exercises: Record<string, Exercise | undefined>,
  at: number,
  days = 28,
): RegionShare[] | null {
  const regions = REGIONS[muscle]
  if (!regions) return null
  const tally: Split = Object.fromEntries(regions.map((r) => [r.id, 0]))
  const from = at - days * 864e5
  for (const s of sessions) {
    if (s.startedAt < from || s.startedAt > at) continue
    for (const e of s.exercises) {
      const ex = exercises[e.exerciseId]
      if (!ex) continue
      const role = ex.primary.includes(muscle) ? 1 : ex.secondary.includes(muscle) ? 0.5 : 0
      if (!role) continue
      const sets = e.sets.filter((x) => x.done && !x.warmup).length
      const split = regionSplit(muscle, ex)
      if (!sets || !split) continue
      for (const [r, w] of Object.entries(split)) if (r in tally) tally[r] += sets * role * w
    }
  }
  const total = Object.values(tally).reduce((a, b) => a + b, 0)
  return regions.map((r) => ({ id: r.id, name: r.name, sets: tally[r.id], share: total ? tally[r.id] / total : 0 }))
}

/** Exercises that mostly train one part (≥ 60% of the muscle's work goes there), main lifts first. */
export function exercisesFor(muscle: MuscleId, region: string, list: Exercise[], staples: ReadonlySet<string>): Exercise[] {
  return list
    .filter((e) => e.primary.includes(muscle) && (regionSplit(muscle, e)?.[region] ?? 0) >= 0.6)
    .sort((a, b) => Number(staples.has(b.id)) - Number(staples.has(a.id)))
}
