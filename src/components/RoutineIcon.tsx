import {
  Beef,
  BicepsFlexed,
  Bike,
  Dumbbell,
  Flame,
  Footprints,
  HandFist,
  HeartPulse,
  Skull,
  Timer,
  TrendingUp,
  Trophy,
  Zap,
  createLucideIcon,
  type LucideIcon,
} from 'lucide-react'
import type { LegacyRoutineIcon, Routine, RoutineIconName } from '../types'
import { ROUTINE_COLORS } from './ui'
import { resolveAccent } from '../theme'

// gym kit lucide doesn't draw, in its 24px / 2px-stroke style
const Barbell = createLucideIcon('barbell', [
  ['path', { d: 'M2 10v4M22 10v4M8 12h8', key: 'bar' }],
  ['rect', { x: '4.5', y: '6', width: '3.5', height: '12', rx: '1', key: 'l' }],
  ['rect', { x: '16', y: '6', width: '3.5', height: '12', rx: '1', key: 'r' }],
])
const Kettlebell = createLucideIcon('kettlebell', [
  ['circle', { cx: '12', cy: '15', r: '6', key: 'body' }],
  ['path', { d: 'M8.6 10.2 8 6.5a4 4 0 0 1 8 0l-.6 3.7', key: 'handle' }],
])
const Plate = createLucideIcon('plate', [
  ['circle', { cx: '12', cy: '12', r: '10', key: 'rim' }],
  ['circle', { cx: '12', cy: '12', r: '6', key: 'lip' }],
  ['circle', { cx: '12', cy: '12', r: '1.5', key: 'hole' }],
])

/** Picker order round the ring, with the name shown under it. */
export const ROUTINE_ICONS: Record<RoutineIconName, [LucideIcon, string]> = {
  dumbbell: [Dumbbell, 'Dumbbell'],
  barbell: [Barbell, 'Barbell'],
  kettlebell: [Kettlebell, 'Kettlebell'],
  plate: [Plate, 'Weight plate'],
  biceps: [BicepsFlexed, 'Arms'],
  fist: [HandFist, 'Grit'],
  flame: [Flame, 'Burn'],
  zap: [Zap, 'Power'],
  skull: [Skull, 'Beast mode'],
  trending: [TrendingUp, 'Overload'],
  trophy: [Trophy, 'PR day'],
  timer: [Timer, 'HIIT'],
  heart: [HeartPulse, 'Cardio'],
  footprints: [Footprints, 'Leg day'],
  bike: [Bike, 'Bike'],
  beef: [Beef, 'Bulk'],
}

const LEGACY: Record<LegacyRoutineIcon, RoutineIconName> = {
  book: 'dumbbell',
  mountain: 'trending',
  target: 'trending',
  rocket: 'zap',
  activity: 'heart',
  star: 'trophy',
  crown: 'trophy',
  swords: 'fist',
  shield: 'fist',
  sun: 'flame',
  moon: 'timer',
  leaf: 'heart',
}

/** The gym icon for a saved name (older names map to their closest one). */
export const gymIcon = (name?: Routine['icon']): RoutineIconName =>
  name && name in ROUTINE_ICONS ? (name as RoutineIconName) : (LEGACY[name as LegacyRoutineIcon] ?? 'dumbbell')

/** A workout's icon in its colour; `tile` draws it on a soft rounded square. */
export function RoutineIcon({ routine, size = 24, tile = false }: { routine: Pick<Routine, 'icon' | 'color'>; size?: number; tile?: boolean }) {
  const Icon = ROUTINE_ICONS[gymIcon(routine.icon)][0]
  const color = routineColor(routine)
  if (!tile) return <Icon size={size} color={color} />
  return (
    <span className="routine-tile" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, width: size * 2, height: size * 2 }}>
      <Icon size={size} color={color} />
    </span>
  )
}

export const routineColor = (r: Pick<Routine, 'color'>): string => ROUTINE_COLORS[r.color] ?? ROUTINE_COLORS.yellow

/** The icon for a list row's solid tile (Row tint=routineColor): dark on light colours, white on dark. */
export function RoutineGlyph({ routine }: { routine: Pick<Routine, 'icon' | 'color'> }) {
  const Icon = ROUTINE_ICONS[gymIcon(routine.icon)][0]
  return <Icon color={resolveAccent({ accent: 'yellow', accentHex: routineColor(routine) }).on} />
}
