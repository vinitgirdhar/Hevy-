import type { Equipment, Exercise } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'

/**
 * What the Hevy app calls our library exercises. An export has to use these exact names: the file carries
 * no ids, so "Barbell Curl" would arrive as a new custom exercise instead of Hevy's "Bicep Curl (Barbell)".
 * Most names follow one rule (kit at the end, in brackets); the table holds the ones that don't.
 */
const TITLES: Record<string, string> = {
  // Chest
  'Incline Dumbbell Press': 'Incline Bench Press (Dumbbell)',
  'Machine Incline Bench Press': 'Incline Chest Press (Machine)',
  'Cable Chest Press': 'Bench Press (Cable)',
  'Cable Fly': 'Cable Fly Crossovers',
  'Cable Low To High Fly': 'Low Cable Fly Crossovers',
  'Pec Deck': 'Butterfly (Pec Deck)',
  'Dumbbell Fly': 'Chest Fly (Dumbbell)',
  'Machine Fly': 'Chest Fly (Machine)',
  'Band Fly': 'Chest Fly (Band)',
  'Dumbbell Incline Fly': 'Incline Chest Fly (Dumbbell)',
  'Dumbbell Decline Fly': 'Decline Chest Fly (Dumbbell)',
  'Dumbbell Squeeze Press': 'Dumbbell Squeeze Press',
  'Svend Press': 'Plate Squeeze (Svend Press)',
  'Incline Push Up': 'Incline Push Ups',
  'Clap Push Up': 'Clap Push Ups',
  'Knee Push Up': 'Kneeling Push Up',
  'Weighted Push Up': 'Push Up (Weighted)',
  Dips: 'Triceps Dip',
  'Weighted Dip': 'Triceps Dip (Weighted)',
  'Assisted Dip': 'Triceps Dip (Assisted)',
  'Ring Dip': 'Ring Dips',
  'Machine Dip': 'Seated Dip Machine',
  // Back
  'Barbell Row': 'Bent Over Row (Barbell)',
  'Dumbbell Row': 'Dumbbell Row',
  'T-Bar Row': 'T Bar Row',
  'Meadows Row': 'Meadows Rows (Barbell)',
  'Dumbbell Chest Supported Row': 'Chest Supported Incline Row (Dumbbell)',
  'Seated Cable Row': 'Seated Cable Row - V Grip (Cable)',
  'Cable Wide Grip Row': 'Seated Cable Row - Bar Wide Grip',
  'Cable Single Arm Row': 'Single Arm Cable Row',
  'Machine Pulldown': 'Lat Pulldown (Machine)',
  'Band Pulldown': 'Lat Pulldown (Band)',
  'Cable Close Grip Pulldown': 'Lat Pulldown - Close Grip (Cable)',
  'Cable Underhand Pulldown': 'Reverse Grip Lat Pulldown (Cable)',
  'Cable Single Arm Pulldown': 'Single Arm Lat Pulldown',
  'Straight Arm Pulldown': 'Straight Arm Lat Pulldown (Cable)',
  'Wide Grip Pull Up': 'Wide Pull Up',
  'Scapular Pull Up': 'Scapular Pull Ups',
  'Assisted Pull Up': 'Pull Up (Assisted)',
  'Weighted Pull Up': 'Pull Up (Weighted)',
  'Weighted Chin Up': 'Chin Up (Weighted)',
  'Back Extension': 'Back Extension (Hyperextension)',
  'Reverse Hyperextension': 'Reverse Hyperextension',
  'Barbell Rack Pull': 'Rack Pull',
  'Trap Bar Deadlift': 'Deadlift (Trap bar)',
  'Sumo Deadlift': 'Sumo Deadlift',
  'Barbell Stiff Leg Deadlift': 'Straight Leg Deadlift',
  // Shoulders
  'Machine Shoulder Press': 'Seated Shoulder Press (Machine)',
  'Smith Machine Shoulder Press': 'Overhead Press (Smith Machine)',
  'Barbell Seated Shoulder Press': 'Seated Overhead Press (Barbell)',
  'Dumbbell Seated Shoulder Press': 'Seated Overhead Press (Dumbbell)',
  'Kettlebell Shoulder Press': 'Kettlebell Shoulder Press',
  'Military Press': 'Standing Military Press (Barbell)',
  'Barbell Push Press': 'Push Press',
  'Pike Push Up': 'Pike Pushup',
  'Plate Front Raise': 'Plate Front Raise',
  'Cable Y Raise': 'Standing Y Raise (Cable)',
  'Rear Delt Fly': 'Rear Delt Reverse Fly (Machine)',
  'Dumbbell Rear Delt Fly': 'Rear Delt Reverse Fly (Dumbbell)',
  'Cable Rear Delt Fly': 'Rear Delt Reverse Fly (Cable)',
  'Face Pull': 'Face Pull',
  'Band Pull Apart': 'Band Pullaparts',
  'Kettlebell Halo': 'Kettlebell Halo',
  // Arms
  'Barbell Curl': 'Bicep Curl (Barbell)',
  'Dumbbell Curl': 'Bicep Curl (Dumbbell)',
  'Cable Curl': 'Bicep Curl (Cable)',
  'Machine Curl': 'Bicep Curl (Machine)',
  'EZ-Bar Curl': 'EZ Bar Biceps Curl',
  'Kettlebell Curl': 'Kettlebell Curl',
  '21s Curl': '21s Bicep Curl',
  'Incline Dumbbell Curl': 'Seated Incline Curl (Dumbbell)',
  'Cable Bayesian Curl': 'Behind the Back Curl (Cable)',
  'Rope Hammer Curl': 'Rope Cable Curl',
  'Dumbbell Cross Body Hammer Curl': 'Cross Body Hammer Curl',
  'Dumbbell Concentration Curl': 'Concentration Curl',
  'Barbell Drag Curl': 'Drag Curl',
  'Wrist Curl': 'Seated Palms Up Wrist Curl',
  'Barbell Wrist Curl': 'Seated Wrist Curl (Barbell)',
  'Barbell Reverse Wrist Curl': 'Seated Wrist Extension (Barbell)',
  'Tricep Pushdown': 'Triceps Pushdown',
  'Cable Rope Pushdown': 'Triceps Rope Pushdown',
  'Cable Reverse Grip Pushdown': 'Reverse Grip Triceps Pushdown',
  'Cable Single Arm Pushdown': 'Single Arm Triceps Pushdown (Cable)',
  'Overhead Tricep Extension': 'Overhead Triceps Extension (Cable)',
  'Dumbbell Overhead Triceps Extension': 'Triceps Extension (Dumbbell)',
  'Barbell Overhead Triceps Extension': 'Triceps Extension (Barbell)',
  'Machine Overhead Triceps Extension': 'Triceps Extension (Machine)',
  'Skull Crusher': 'Skullcrusher (Barbell)',
  'Dumbbell Skull Crusher': 'Skullcrusher (Dumbbell)',
  'Close Grip Bench Press': 'Bench Press - Close Grip (Barbell)',
  // Legs
  'Back Squat': 'Squat (Barbell)',
  'Bodyweight Squat': 'Squat (Bodyweight)',
  'Front Squat': 'Front Squat',
  'Goblet Squat': 'Goblet Squat',
  'Zercher Squat': 'Zercher Squat',
  'Horizontal Leg Press': 'Leg Press Horizontal (Machine)',
  'Dumbbell Lateral Lunge': 'Lateral Lunge',
  'Barbell Step Up': 'Step Up',
  'Dumbbell Step Up': 'Dumbbell Step Up',
  'Machine Single Leg Extension': 'Single Leg Extensions',
  'Machine Standing Leg Curl': 'Standing Leg Curls',
  'Nordic Hamstring Curl': 'Nordic Hamstrings Curls',
  'Glute Ham Raise': 'Glute Ham Raise',
  'Cable Glute Kickback': 'Standing Cable Glute Kickbacks',
  'Cable Pull Through': 'Cable Pull Through',
  'Fire Hydrant': 'Fire Hydrants',
  'Kettlebell Swing': 'Kettlebell Swing',
  'Smith Machine Standing Calf Raise': 'Standing Calf Raise (Smith)',
  'Seated Calf Raise': 'Seated Calf Raise',
  'Single Leg Calf Raise': 'Single Leg Standing Calf Raise',
  'Dumbbell Single Leg Calf Raise': 'Single Leg Standing Calf Raise (Dumbbell)',
  'Machine Single Leg Calf Raise': 'Single Leg Standing Calf Raise (Machine)',
  'Leg Press Calf Raise': 'Calf Extension (Machine)',
  // Core
  'Ab Wheel Rollout': 'Ab Wheel',
  'Cable Crunch': 'Cable Crunch',
  'Cable Pallof Press': 'Cable Core Pallof Press',
  'Russian Twist': 'Russian Twist (Bodyweight)',
  'Plate Russian Twist': 'Russian Twist (Weighted)',
  'Landmine Rotation': 'Landmine 180',
  'Rotary Torso': 'Torso Rotation',
  "Captain's Chair Leg Raise": 'Leg Raise Parallel Bars',
  'Toes To Bar': 'Toes to Bar',
  'Flutter Kick': 'Flutter Kicks',
  'L Sit': 'L-Sit Hold',
  // Whole body
  'Barbell Clean': 'Clean',
  'Kettlebell Clean': 'Kettlebell Clean',
  'Barbell Power Clean': 'Power Clean',
  'Barbell Hang Clean': 'Hang Clean',
  'Barbell Clean And Press': 'Clean and Press',
  'Barbell Snatch': 'Snatch',
  'Dumbbell Snatch': 'Dumbbell Snatch',
  'Kettlebell Snatch': 'Kettlebell Snatch',
  'Kettlebell Turkish Get Up': 'Kettlebell Turkish Get Up',
  "Dumbbell Farmer's Walk": 'Farmers Walk',
  'Battle Rope Waves': 'Battle Ropes',
  'Medicine Ball Slam': 'Ball Slams',
}

const KITS = ['Smith Machine', 'Trap Bar', 'EZ-Bar', 'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell', 'Band', 'Landmine', 'Plate']
const SUFFIX: Partial<Record<Equipment, string>> = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', kettlebell: 'Kettlebell' }

/** "Dumbbell Lateral Raise" → "Lateral Raise (Dumbbell)", "Lateral Raise" (dumbbell) → "Lateral Raise (Dumbbell)" */
function kitLast(name: string, equipment: Equipment): string {
  const kit = KITS.find((k) => name.startsWith(`${k} `))
  if (kit) return `${name.slice(kit.length + 1)} (${kit.replace('-', ' ')})`
  const suffix = SUFFIX[equipment]
  return suffix && !name.includes(suffix) ? `${name} (${suffix})` : name
}

const LIBRARY = new Set(DEFAULT_EXERCISES.map((e) => e.name))

/** Hevy's name for an exercise. Your own (or renamed) exercises keep exactly the name you gave them. */
export function hevyTitle(e: Pick<Exercise, 'name' | 'equipment'>): string {
  return LIBRARY.has(e.name) ? (TITLES[e.name] ?? kitLast(e.name, e.equipment)) : e.name
}

/** Hevy logs a bodyweight lift with added weight as its own exercise: "Pull Up (Weighted)". */
export function weightedTitle(e: Pick<Exercise, 'name' | 'equipment'>): string {
  const title = hevyTitle(e)
  if (e.equipment !== 'bodyweight' || !LIBRARY.has(e.name)) return title
  return title.endsWith('(Hyperextension)') ? title.replace('(Hyper', '(Weighted Hyper') : `${title.replace(/ \(Bodyweight\)$/, '')} (Weighted)`
}

const byTitle = new Map<string, string>()
for (const e of DEFAULT_EXERCISES) if (e.equipment === 'bodyweight') byTitle.set(weightedTitle(e).toLowerCase(), e.name)
for (const e of DEFAULT_EXERCISES) {
  const title = hevyTitle(e).toLowerCase()
  if (!byTitle.has(title)) byTitle.set(title, e.name)
}

/** The other way round: our library name for a name in a Hevy file. */
export const fromHevyTitle = (title: string): string | undefined => byTitle.get(title.trim().toLowerCase())
