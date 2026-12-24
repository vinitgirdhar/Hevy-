import type { Equipment, Exercise, Session, SetEntry } from '../types'
import { uid } from './format'
import { LB_PER_KG } from './units'
import { searchExercises } from './search'
import { guessExercise } from '../brain/guessExercise'
import { fromHevyTitle } from './hevyNames'

/**
 * Import workout history from other gym apps' CSV exports (Hevy, Strong, FitNotes, our own export, and
 * most others). One reader finds the columns by name, so it doesn't need a parser per app.
 */

export type ImportSource = 'Hevy' | 'Strong' | 'FitNotes' | 'HEVY (this app)' | 'CSV'
export type WeightUnitGuess = 'kg' | 'lb' | null

export interface ImportedSet {
  weight: number // in the file's unit
  reps: number
  warmup: boolean
  tag?: SetEntry['tag']
  effort?: SetEntry['effort']
}
export interface ImportedWorkout {
  name: string
  startedAt: number
  endedAt?: number
  exercises: Array<{ name: string; sets: ImportedSet[] }>
}
export interface ParsedFile {
  source: ImportSource
  /** null when the file doesn't say (Strong): ask the user */
  unit: WeightUnitGuess
  workouts: ImportedWorkout[]
}

// ---------- CSV ----------

/** RFC 4180-ish: quotes, doubled quotes, CRLF; comma or semicolon, whichever the header uses. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? undefined : src.indexOf('\n'))
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') ((cell += '"'), i++)
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === sep) (row.push(cell), (cell = ''))
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((x) => x.trim() !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim() !== '')) rows.push(row)
  return rows
}

// ---------- dates ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Local time from the formats gym apps use: "2024-01-08 18:30:00", ISO, "8 Jan 2024, 18:30", "Jan 8, 2024, 6:30 PM". */
export function parseDate(raw: string): number | null {
  const s = raw.trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const t = Date.parse(s)
    return Number.isNaN(t) ? null : t
  }
  const h12 = (h: number, ap?: string) => (ap ? (h % 12) + (/p/i.test(ap) ? 12 : 0) : h)
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], h12(+(m[4] ?? 12), m[7]), +(m[5] ?? 0), +(m[6] ?? 0)).getTime()
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?)?/i)
  if (m && MONTHS.includes(m[2].toLowerCase()))
    return new Date(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1], h12(+(m[4] ?? 12), m[6]), +(m[5] ?? 0)).getTime()
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?)?/i)
  if (m && MONTHS.includes(m[1].toLowerCase()))
    return new Date(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2], h12(+(m[4] ?? 12), m[6]), +(m[5] ?? 0)).getTime()
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i) // day/month/year
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], h12(+(m[4] ?? 12), m[6]), +(m[5] ?? 0)).getTime()
  return null
}

/** "1h 5m", "45m", "3900" (seconds) → ms */
function parseDuration(raw: string): number | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null
  if (/^\d+$/.test(s)) return +s * 1000
  const h = s.match(/(\d+)\s*h/)?.[1]
  const mi = s.match(/(\d+)\s*m/)?.[1]
  const se = s.match(/(\d+)\s*s/)?.[1]
  if (!h && !mi && !se) return null
  return ((+(h ?? 0) * 60 + +(mi ?? 0)) * 60 + +(se ?? 0)) * 1000
}

// ---------- reading a file ----------

const num = (v: string | undefined) => {
  const n = Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

export function readExport(text: string): ParsedFile {
  const rows = parseCSV(text)
  if (rows.length < 2) throw new Error('This file is empty or not a CSV export.')
  const head = rows[0].map((h) => h.trim().toLowerCase())
  const col = (...res: RegExp[]) => {
    for (const re of res) {
      const i = head.findIndex((h) => re.test(h))
      if (i >= 0) return i
    }
    return -1
  }
  const c = {
    date: col(/^start_time$/, /^date$/, /^workout date$/, /^start time$/, /date/),
    end: col(/^end_time$/, /^end time$/),
    title: col(/^title$/, /^workout name$/, /^session$/, /^routine/, /^workout$/),
    exercise: col(/^exercise_title$/, /^exercise name$/, /^exercise$/, /exercise/),
    setType: col(/^set_type$/, /^set order$/, /^set type$/),
    warmup: col(/^warmup$/, /warm/),
    weight: col(/^weight_kg$/, /^weight_lbs?$/, /^weight \((kgs?|lbs?)\)$/, /^weight$/, /^weight/),
    unitCol: col(/^weight unit$/, /^unit$/),
    reps: col(/^reps$/, /^rep/),
    rpe: col(/^rpe$/, /^effort/),
    duration: col(/^duration$/, /^duration_min$/),
    seconds: col(/^duration_seconds$/, /^seconds$/),
    distance: col(/^distance/),
  }
  if (c.date < 0 || c.exercise < 0 || c.reps < 0)
    throw new Error('Couldn’t find the date, exercise and reps columns. Export as CSV from your app’s settings and try again.')

  const source: ImportSource = head.includes('exercise_title')
    ? 'Hevy'
    : head.includes('effort_1to5')
      ? 'HEVY (this app)'
      : head.includes('set order') && head.includes('workout name')
        ? 'Strong'
        : head.includes('category')
          ? 'FitNotes'
          : 'CSV'
  const wHead = c.weight >= 0 ? head[c.weight] : ''
  let unit: WeightUnitGuess = /lb/.test(wHead) ? 'lb' : /kg/.test(wHead) ? 'kg' : null

  const byKey = new Map<string, ImportedWorkout>()
  for (const r of rows.slice(1)) {
    const start = parseDate(r[c.date] ?? '')
    const exName = (r[c.exercise] ?? '').trim()
    if (start === null || !exName) continue
    const setType = (c.setType >= 0 ? r[c.setType] : '').trim().toLowerCase()
    if (setType === 'rest timer' || setType === 'note') continue // Strong's non-set rows
    const reps = Math.round(num(r[c.reps]))
    const weight = c.weight >= 0 ? num(r[c.weight]) : 0
    const rpe = c.rpe >= 0 ? num(r[c.rpe]) : 0
    const timed = num(r[c.seconds]) > 0 || num(r[c.distance]) > 0
    // a to-failure set has an effort level and no reps: 1–5 in our old files, RPE 6–10 everywhere else
    const level = head[c.rpe] === 'effort_1to5' ? rpe : reps <= 0 && !timed && rpe > 5 ? rpe - 5 : 0
    const effort = level >= 1 && level <= 5 ? (Math.round(level) as SetEntry['effort']) : undefined
    if (reps <= 0 && !effort) continue // cardio / timed sets: nothing we can log yet
    if (unit === null && c.unitCol >= 0) unit = /lb/i.test(r[c.unitCol] ?? '') ? 'lb' : /kg/i.test(r[c.unitCol] ?? '') ? 'kg' : null
    const title = (c.title >= 0 ? r[c.title] : '').trim() || 'Workout'
    // one workout per start time (or per day for apps without times) and title
    const key = `${start}|${title}`
    let w = byKey.get(key)
    if (!w) {
      const end = c.end >= 0 ? parseDate(r[c.end] ?? '') : null
      const dur = c.duration >= 0 ? (head[c.duration] === 'duration_min' ? num(r[c.duration]) * 60000 : parseDuration(r[c.duration] ?? '')) : null
      w = { name: title, startedAt: start, endedAt: end ?? (dur ? start + dur : undefined), exercises: [] }
      byKey.set(key, w)
    }
    let ex = w.exercises.find((e) => e.name === exName)
    if (!ex) w.exercises.push((ex = { name: exName, sets: [] }))
    const warm = setType === 'warmup' || setType === 'w' || (c.warmup >= 0 && /^(yes|true|1)$/i.test(r[c.warmup] ?? ''))
    const tag: SetEntry['tag'] = setType === 'dropset' || setType === 'd' ? 'drop' : setType === 'failure' || setType === 'f' ? 'failure' : undefined
    ex.sets.push({ weight, reps, warmup: warm, ...(tag ? { tag } : {}), ...(effort ? { effort } : {}) })
  }
  const workouts = [...byKey.values()].sort((a, b) => a.startedAt - b.startedAt)
  if (!workouts.length) throw new Error('No sets with reps found in this file.')
  return { source, unit, workouts }
}

// ---------- exercises ----------

const EQUIP: Array<[RegExp, Equipment, string]> = [
  [/smith/, 'machine', 'smith machine'],
  [/dumbbell/, 'dumbbell', 'dumbbell'],
  [/barbell|ez bar|ez-bar|trap bar/, 'barbell', 'barbell'],
  [/cable/, 'cable', 'cable'],
  [/machine|lever|plate loaded/, 'machine', 'machine'],
  [/kettlebell/, 'kettlebell', 'kettlebell'],
  [/band/, 'other', 'band'],
  [/body ?weight|assisted|weighted/, 'bodyweight', ''],
]
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[–—-]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// how other apps spell lifts we name differently (applied to the cleaned name, equipment removed)
const ALIASES: Array<[RegExp, string]> = [
  [/\bbiceps? curl\b/, 'curl'],
  [/\btriceps\b/, 'tricep'],
  [/\bbent over row\b/, 'row'],
  [/^(butterfly|pec deck|chest fly machine)$/, 'pec deck'],
  [/\bcable (fly )?crossovers?\b|\bcable fly crossovers?\b/, 'cable fly'],
  [/\b(rear delt )?reverse fly\b/, 'rear delt fly'],
  [/\bskullcrushers?\b/, 'skull crusher'],
  [/\bpull ?ups?\b/, 'pull up'],
  [/\bchin ?ups?\b/, 'chin up'],
  [/\bpush ?ups?\b/, 'push up'],
]
// dumbbell versions we name with the equipment in the middle
const DUMBBELL_NAMES: Record<string, string> = {
  'incline bench press': 'incline dumbbell press',
  'bench press': 'dumbbell bench press',
  'overhead press': 'dumbbell shoulder press',
  'shoulder press': 'dumbbell shoulder press',
  curl: 'dumbbell curl',
}
const alias = (b: string) => ALIASES.reduce((x, [re, to]) => x.replace(re, to), b)

/**
 * Find the library exercise an imported name means. "Bench Press (Barbell)" → Bench Press,
 * "Bicep Curl (Dumbbell)" → Dumbbell Curl. Null when nothing is a confident match.
 */
export function matchExercise(name: string, list: Exercise[]): Exercise | null {
  const byName = new Map(list.map((e) => [clean(e.name), e]))
  const exact = byName.get(clean(name)) ?? byName.get(clean(fromHevyTitle(name) ?? ''))
  if (exact) return exact
  const paren = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  const raw = paren ? paren[1] : name
  const hint = clean(paren ? paren[2] : '')
  const eq = EQUIP.find(([re]) => re.test(hint) || re.test(clean(raw)))
  const ok = (e: Exercise) => !eq || e.equipment === eq[1] || eq[1] === 'bodyweight'
  const byExact = (base: string): Exercise | undefined => {
    if (eq?.[1] === 'dumbbell' && DUMBBELL_NAMES[base]) {
      const d = byName.get(DUMBBELL_NAMES[base])
      if (d) return d
    }
    // "dumbbell lateral raise", then plain "lateral raise" if it's that equipment (or the app's barbell default)
    for (const t of eq ? [`${eq[2]} ${base}`, base, `${base} ${eq[2]}`] : [base]) {
      const hit = byName.get(clean(t))
      if (hit && (!eq || t !== base || hit.equipment === eq[1] || eq[1] === 'barbell' || eq[1] === 'bodyweight')) return hit
    }
    return undefined
  }
  // the whole name first (exact, then search: every word must match, main lifts rank first) …
  const full = alias(clean(raw))
  const hit = byExact(full) ?? searchExercises(full, list).find(ok)
  if (hit) return hit
  // … then without a variant after a dash: "Seated Cable Row - V Grip" → Seated Cable Row
  const short = alias(clean(raw.split(/\s[-–—]\s/)[0]))
  if (short === full) return null
  return byExact(short) ?? searchExercises(short, list).find(ok) ?? null
}

export interface ImportPlan {
  sessions: Session[]
  /** exercises not in the library, created as your own (muscles guessed from the name) */
  newExercises: Exercise[]
  /** workouts already in your history (same start within 5 minutes and same name) */
  duplicates: number
  sets: number
  matched: number
}

/** Turn a parsed file into sessions for the store: weights to kg, names to exercises, duplicates skipped. */
export function planImport(file: ParsedFile, unit: 'kg' | 'lb', exercises: Exercise[], existing: Session[]): ImportPlan {
  const list = [...exercises]
  const ids = new Map<string, string>()
  const newExercises: Exercise[] = []
  let matched = 0
  const idFor = (name: string) => {
    const known = ids.get(name)
    if (known) return known
    let e = matchExercise(name, list)
    if (e) matched++
    else {
      const g = guessExercise(name, exercises)
      e = { id: uid(), name: name.trim(), equipment: g.equipment, primary: g.primary, secondary: g.secondary, custom: true }
      newExercises.push(e)
      list.push(e)
    }
    ids.set(name, e.id)
    return e.id
  }
  const toKg = (w: number) => Math.round((unit === 'lb' ? w / LB_PER_KG : w) * 100) / 100
  const isDup = (w: ImportedWorkout) =>
    existing.some((s) => Math.abs(s.startedAt - w.startedAt) < 5 * 60000 && s.name.trim().toLowerCase() === w.name.trim().toLowerCase())

  let duplicates = 0
  let sets = 0
  const sessions: Session[] = []
  for (const w of file.workouts) {
    if (isDup(w)) {
      duplicates++
      continue
    }
    sessions.push({
      id: uid(),
      name: w.name,
      startedAt: w.startedAt,
      endedAt: w.endedAt ?? w.startedAt + w.exercises.reduce((a, e) => a + e.sets.length, 0) * 3 * 60000,
      exercises: w.exercises.map((e) => ({
        id: uid(),
        exerciseId: idFor(e.name),
        sets: e.sets.map((x) => {
          sets++
          return {
            id: uid(),
            weight: toKg(x.weight),
            reps: x.reps,
            done: true,
            ...(x.warmup ? { warmup: true } : {}),
            ...(x.tag ? { tag: x.tag } : {}),
            ...(x.effort ? { effort: x.effort } : {}),
          }
        }),
      })),
    })
  }
  return { sessions, newExercises, duplicates, sets, matched }
}
