// Program templates as plain data, so the backend can serve / extend them later without UI changes.
// Splits follow the widely used evidence-based structures (full body, upper/lower, push/pull/legs, hybrid, body-part),
// built from movement-pattern slots rather than fixed exercises.

export type Slot =
  | 'squat'
  | 'hinge'
  | 'hpush'
  | 'incline'
  | 'vpush'
  | 'hpull'
  | 'vpull'
  | 'lunge'
  | 'kneeExt'
  | 'kneeFlex'
  | 'calf'
  | 'biceps'
  | 'triceps'
  | 'lateral'
  | 'rear'
  | 'chestIso'
  | 'core'
  | 'traps'
  | 'glute'

export interface SlotRef {
  slot: Slot
  /** main lift of the day: heavier scheme, never trimmed by session length */
  main?: boolean
}

export interface DayTemplate {
  name: string
  slots: SlotRef[]
}

export type ProgramId = 'full-body' | 'upper-lower' | 'ppl' | 'hybrid' | 'body-part'

export interface Program {
  id: ProgramId
  name: string
  blurb: string
  /** days/week this program supports, mapped to its day rotation */
  days: Partial<Record<number, DayTemplate[]>>
  bestFor: Array<'beginner' | 'intermediate' | 'advanced'>
}

const m = (slot: Slot): SlotRef => ({ slot, main: true })
const a = (slot: Slot): SlotRef => ({ slot })

const FULL_A: DayTemplate = { name: 'Full Body A', slots: [m('squat'), m('hpush'), m('hpull'), a('kneeFlex'), a('lateral'), a('core')] }
const FULL_B: DayTemplate = { name: 'Full Body B', slots: [m('hinge'), m('vpush'), m('vpull'), a('lunge'), a('biceps'), a('triceps')] }
const FULL_C: DayTemplate = { name: 'Full Body C', slots: [m('squat'), m('incline'), m('hpull'), a('glute'), a('rear'), a('core')] }

const UPPER_A: DayTemplate = { name: 'Upper A', slots: [m('hpush'), m('hpull'), a('vpush'), a('vpull'), a('lateral'), a('triceps'), a('biceps')] }
const UPPER_B: DayTemplate = { name: 'Upper B', slots: [m('vpush'), m('vpull'), a('incline'), a('hpull'), a('rear'), a('biceps'), a('triceps')] }
const LOWER_A: DayTemplate = { name: 'Lower A', slots: [m('squat'), m('hinge'), a('kneeExt'), a('kneeFlex'), a('calf'), a('core')] }
const LOWER_B: DayTemplate = { name: 'Lower B', slots: [m('hinge'), m('lunge'), a('squat'), a('kneeFlex'), a('glute'), a('calf')] }

const PUSH: DayTemplate = { name: 'Push', slots: [m('hpush'), m('vpush'), a('incline'), a('lateral'), a('chestIso'), a('triceps')] }
const PULL: DayTemplate = { name: 'Pull', slots: [m('vpull'), m('hpull'), a('hpull'), a('rear'), a('biceps'), a('traps')] }
const LEGS: DayTemplate = { name: 'Legs', slots: [m('squat'), m('hinge'), a('lunge'), a('kneeExt'), a('kneeFlex'), a('calf')] }
const PUSH_B: DayTemplate = { name: 'Push B', slots: [m('vpush'), m('incline'), a('hpush'), a('lateral'), a('triceps'), a('triceps')] }
const PULL_B: DayTemplate = { name: 'Pull B', slots: [m('hpull'), m('vpull'), a('rear'), a('biceps'), a('biceps'), a('core')] }
const LEGS_B: DayTemplate = { name: 'Legs B', slots: [m('hinge'), m('squat'), a('glute'), a('kneeFlex'), a('calf'), a('core')] }

export const PROGRAMS: Program[] = [
  {
    id: 'full-body',
    name: 'Full Body',
    blurb: 'Every muscle 2–3× a week. Best start for beginners and busy weeks.',
    days: { 2: [FULL_A, FULL_B], 3: [FULL_A, FULL_B, FULL_C] },
    bestFor: ['beginner', 'intermediate'],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    blurb: 'Each muscle twice a week with room to recover. The all-round favourite.',
    days: { 2: [UPPER_A, LOWER_A], 4: [UPPER_A, LOWER_A, UPPER_B, LOWER_B] },
    bestFor: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    blurb: 'Grouped by movement. 3 days = once a week, 6 days = twice a week.',
    days: { 3: [PUSH, PULL, LEGS], 6: [PUSH, PULL, LEGS, PUSH_B, PULL_B, LEGS_B] },
    bestFor: ['intermediate', 'advanced'],
  },
  {
    id: 'hybrid',
    name: 'Upper / Lower + PPL',
    blurb: 'Strength-leaning upper/lower days plus a volume push/pull/legs block.',
    days: { 5: [UPPER_A, LOWER_A, PUSH, PULL, LEGS] },
    bestFor: ['intermediate', 'advanced'],
  },
  {
    id: 'body-part',
    name: 'Body-part Split',
    blurb: 'One area per day, lots of volume per session. Classic bodybuilding layout.',
    days: {
      5: [
        { name: 'Chest', slots: [m('hpush'), m('incline'), a('chestIso'), a('hpush'), a('triceps')] },
        { name: 'Back', slots: [m('vpull'), m('hpull'), a('hpull'), a('rear'), a('traps')] },
        { name: 'Legs', slots: [m('squat'), m('hinge'), a('kneeExt'), a('kneeFlex'), a('calf')] },
        { name: 'Shoulders', slots: [m('vpush'), a('lateral'), a('rear'), a('lateral'), a('traps')] },
        { name: 'Arms & Core', slots: [a('biceps'), a('triceps'), a('biceps'), a('triceps'), a('core')] },
      ],
    },
    bestFor: ['advanced'],
  },
]

/** Exercise candidates per slot, best first. Filtered by the user's equipment. */
export const SLOT_EXERCISES: Record<Slot, string[]> = {
  squat: ['squat', 'front-squat', 'hack-squat', 'leg-press', 'goblet-squat', 'bulgarian-split-squat'],
  hinge: ['deadlift', 'romanian-deadlift', 'hip-thrust', 'back-extension'],
  hpush: ['bench-press', 'db-bench-press', 'machine-chest-press', 'dips', 'push-up'],
  incline: ['incline-bench-press', 'incline-db-press', 'push-up'],
  vpush: ['overhead-press', 'db-shoulder-press', 'arnold-press', 'push-up'],
  hpull: ['barbell-row', 'seated-cable-row', 'db-row', 't-bar-row'],
  vpull: ['pull-up', 'lat-pulldown', 'straight-arm-pulldown'],
  lunge: ['bulgarian-split-squat', 'walking-lunge', 'goblet-squat'],
  kneeExt: ['leg-extension', 'goblet-squat', 'walking-lunge'],
  kneeFlex: ['leg-curl', 'seated-leg-curl', 'romanian-deadlift', 'back-extension'],
  calf: ['standing-calf-raise', 'seated-calf-raise'],
  biceps: ['barbell-curl', 'db-curl', 'incline-db-curl', 'hammer-curl', 'cable-curl', 'preacher-curl'],
  triceps: ['tricep-pushdown', 'overhead-tricep-ext', 'skull-crusher', 'close-grip-bench', 'dips'],
  lateral: ['lateral-raise', 'cable-lateral-raise', 'upright-row'],
  rear: ['face-pull', 'rear-delt-fly'],
  chestIso: ['cable-fly', 'pec-deck', 'push-up'],
  core: ['hanging-leg-raise', 'cable-crunch', 'ab-wheel', 'plank', 'crunch'],
  traps: ['shrug', 'upright-row'],
  glute: ['hip-thrust', 'abductor-machine', 'bulgarian-split-squat'],
}

export type Focus = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'glutes' | 'core'

/** Extra slot added on days that already train the focus area. */
export const FOCUS_SLOTS: Record<Focus, { trigger: Slot[]; extra: Slot }> = {
  chest: { trigger: ['hpush', 'incline'], extra: 'chestIso' },
  back: { trigger: ['hpull', 'vpull'], extra: 'vpull' },
  shoulders: { trigger: ['vpush', 'lateral'], extra: 'lateral' },
  arms: { trigger: ['biceps', 'triceps', 'hpull', 'hpush'], extra: 'biceps' },
  legs: { trigger: ['squat', 'lunge'], extra: 'kneeExt' },
  glutes: { trigger: ['hinge', 'squat', 'lunge'], extra: 'glute' },
  core: { trigger: ['squat', 'hinge', 'core'], extra: 'core' },
}
