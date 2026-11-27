import {
  Activity,
  Bike,
  BookOpen,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Mountain,
  Rocket,
  Shield,
  Star,
  Sun,
  Swords,
  Target,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Routine, RoutineIconName } from '../types'
import { ROUTINE_COLORS } from './ui'

export const ROUTINE_ICONS: Record<RoutineIconName, LucideIcon> = {
  book: BookOpen,
  dumbbell: Dumbbell,
  flame: Flame,
  zap: Zap,
  heart: Heart,
  mountain: Mountain,
  footprints: Footprints,
  target: Target,
  trophy: Trophy,
  rocket: Rocket,
  activity: Activity,
  bike: Bike,
  timer: Timer,
  star: Star,
  crown: Crown,
  swords: Swords,
  shield: Shield,
  sun: Sun,
  moon: Moon,
  leaf: Leaf,
}

/** A workout's icon in its colour; `tile` draws it on a soft rounded square. */
export function RoutineIcon({ routine, size = 24, tile = false }: { routine: Pick<Routine, 'icon' | 'color'>; size?: number; tile?: boolean }) {
  const Icon = ROUTINE_ICONS[routine.icon ?? 'book'] ?? BookOpen
  const color = ROUTINE_COLORS[routine.color] ?? ROUTINE_COLORS.yellow
  if (!tile) return <Icon size={size} color={color} />
  return (
    <span className="routine-tile" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, width: size * 2, height: size * 2 }}>
      <Icon size={size} color={color} />
    </span>
  )
}
