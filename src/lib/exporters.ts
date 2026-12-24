import type { AppData, Exercise, Session, SetEntry } from '../types'
import { analyzeMuscles, recoveryProfile } from '../brain/recovery'
import { exerciseHistory, summarize, weeklyStreak } from '../brain/stats'
import { fmtDate } from './format'
import { LB_PER_KG } from './units'
import { hevyTitle, weightedTitle } from './hevyNames'
import { isIOS } from './platform'

/**
 * Save a file on the device; false when the user closed the share sheet. iOS home-screen apps can't reliably
 * download, so there it's the share sheet ("Save to Files"). No title next to the file: iOS would save it as
 * an extra text file. Android and computers download straight to Downloads, where other apps can pick it up.
 */
export async function saveFile(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type })
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

const two = (n: number) => String(n).padStart(2, '0')
/** local calendar day, 2026-12-24 (toISOString would give yesterday just after midnight in India) */
const day = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export function exportDataset(d: Partial<AppData>): Promise<boolean> {
  return saveFile(
    `hevy-backup-${day(Date.now())}.json`,
    JSON.stringify({ ...d, exportedAt: new Date().toISOString(), version: 1 }, null, 2),
    'application/json',
  )
}

// ---------- workouts as CSV ----------

export interface CsvOptions {
  unit?: 'kg' | 'lb'
  warmups?: boolean
}
type ExerciseMap = Record<string, Exercise | undefined>

/** One exercise of a workout, ready to write: name and note the way Hevy has them. */
interface Block {
  title: string
  note: string
  superset?: number
  bodyweight: boolean
  sets: SetEntry[]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const round2 = (n: number) => Math.round(n * 100) / 100
/** quoted text on one line: some readers split the file on line breaks, even inside quotes */
const text = (s: string) => `"${s.replace(/\s+/g, ' ').trim().replace(/"/g, '""')}"`
/** our 1–5 effort is reps in reserve, the same scale as RPE 6–10 */
const rpe = (x: SetEntry) => (x.effort ? x.effort + 5 : '')

/** Superset number per exercise (0, 1, … in each workout), from which set was done straight after which. */
function supersetIds(s: Session): Map<string, number> {
  const owner = new Map(s.exercises.flatMap((e) => e.sets.map((x) => [x.id, e.id] as const)))
  const here = new Set(s.exercises.map((e) => e.id))
  const group = new Map<string, number>()
  let next = 0
  for (const e of s.exercises)
    for (const partner of [e.supersetOf, ...e.sets.map((x) => x.pairedWith && owner.get(x.pairedWith))]) {
      if (!partner || partner === e.id || !here.has(partner)) continue
      const id = group.get(partner) ?? group.get(e.id) ?? next++
      group.set(partner, id).set(e.id, id)
    }
  return group
}

/** Hevy has one note per exercise; ours sit on sets. */
function exerciseNote(sets: SetEntry[]): string {
  const notes = sets.flatMap((x, i) => (x.note?.trim() ? [{ n: i + 1, note: x.note.trim() }] : []))
  return new Set(notes.map((x) => x.note)).size < 2 ? (notes[0]?.note ?? '') : notes.map((x) => `Set ${x.n}: ${x.note}`).join(' · ')
}

function blocks(s: Session, exercises: ExerciseMap, warmups: boolean): Block[] {
  const supersets = supersetIds(s)
  return s.exercises.flatMap((e) => {
    const sets = e.sets.filter((x) => x.done && (warmups || !x.warmup))
    if (!sets.length) return []
    const ex = exercises[e.exerciseId]
    const title = !ex ? 'Deleted exercise' : sets.some((x) => x.weight > 0) ? weightedTitle(ex) : hevyTitle(ex)
    return [{ title, note: exerciseNote(sets), superset: supersets.get(e.id), bodyweight: ex?.equipment === 'bodyweight', sets }]
  })
}

const setType = (x: SetEntry) => (x.warmup ? 'warmup' : x.tag === 'drop' ? 'dropset' : (x.tag ?? 'normal'))

/**
 * Workouts exactly as the Hevy app exports them (checked against real export files): 14 columns, one row per
 * set, newest workout first, text quoted, numbers bare, local time, CRLF. Apps that read Hevy files take it as is.
 */
export function sessionsCSV(sessions: Session[], exercises: ExerciseMap, { unit = 'kg', warmups = true }: CsvOptions = {}): string {
  const [weightCol, distanceCol] = unit === 'lb' ? ['weight_lbs', 'distance_miles'] : ['weight_kg', 'distance_km']
  const head = ['title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes', 'set_index', 'set_type']
  const rows = [[...head, weightCol, 'reps', distanceCol, 'duration_seconds', 'rpe'].map(text).join(',')]
  const when = (t: number) => {
    const d = new Date(t)
    return text(`${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`)
  }
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const workout = [text(s.name), when(s.startedAt), when(s.endedAt ?? s.startedAt), text('')]
    for (const b of blocks(s, exercises, warmups))
      b.sets.forEach((x, i) => {
        const weight = b.bodyweight && !x.weight ? '' : round2(unit === 'lb' ? x.weight * LB_PER_KG : x.weight)
        rows.push([...workout, text(b.title), b.superset ?? '', text(b.note), i, text(setType(x)), weight, x.reps || '', '', '', rpe(x)].join(','))
      })
  }
  return rows.join('\r\n')
}

/** The file name is the one the Hevy app uses. */
export const exportWorkouts = (sessions: Session[], exercises: ExerciseMap, options?: CsvOptions): Promise<boolean> =>
  saveFile('workout_data.csv', sessionsCSV(sessions, exercises, options), 'text/csv')
/** Compact, token-friendly training summary an LLM can reason over. */
export const DEFAULT_ASK =
  'Analyse progress, weak points, recovery and volume balance, then give me a concrete plan for next week with sets, reps and target weights.'

/** `ask` is the coaching request (preset or the user's own words); the log below it is always the same. */
export function buildAIPrompt(d: AppData, days: number, ask: string = DEFAULT_ASK): string {
  const now = Date.now()
  const ex = Object.fromEntries(d.exercises.map((e) => [e.id, e]))
  const recent = d.sessions.filter((s) => s.startedAt >= now - days * 864e5).sort((a, b) => a.startedAt - b.startedAt)
  const muscles = analyzeMuscles(d.sessions, ex, now, recoveryProfile(d.profile))
  const streak = weeklyStreak(d.sessions, d.profile.weeklyGoal, now)
  const total = summarize(recent)

  const p = d.profile
  const who = [
    p.age && `${p.age} y`,
    p.bodyModel,
    p.weightKg && `${p.weightKg} kg body weight`,
    p.experience,
    p.goal && `goal: ${p.goal === 'muscle' ? 'build muscle' : p.goal}`,
  ]
    .filter(Boolean)
    .join(' · ')

  const lines: string[] = [
    `You are my strength coach. My training log from the HEVY app (last ${days} days) is below. All weights are in kg.`,
    '',
    'WHAT I WANT:',
    ask,
    '',
    'HOW TO ANSWER:',
    '- Open with a 3-bullet summary of what matters most.',
    '- Draw the charts asked for. If you can create artifacts or run code, make real charts (clean, labelled axes, dates on the x-axis); otherwise use clear tables.',
    '- Use my actual numbers. Keep it short and practical: no generic advice, no disclaimers.',
    '',
    `ME: ${who || 'no profile details'} · aim ${p.weeklyGoal} workouts/week · streak ${streak.current} weeks (best ${streak.best}) · ${streak.thisWeek} this week`,
    `TOTALS (last ${days} days): ${recent.length} sessions · ${total.sets} sets · ${total.reps} reps · ${total.volume} kg volume`,
    '',
    'RECOVERY NOW (freshness %, sets in the last 7 days). Model: fatigue per set from closeness to my best, failure/drop sets, eccentric lifts, new exercises and my session rating; clears faster or slower with age, sex and experience. No sleep data.',
    muscles.map((m) => `${m.name} ${m.pct}% (${m.weeklySets} sets)`).join('; '),
    '',
    'SESSIONS (exercise: weight×reps; weight@N = effort 1–5 toward failure; rating = how hard the whole workout felt, 1 Easy … 6 Gandfaad, beyond my best):',
  ]
  for (const s of recent) {
    const rating = s.rating ? ` · rated ${s.rating}/6` : ''
    lines.push(`## ${fmtDate(s.startedAt)} — ${s.name}${s.endedAt ? ` (${Math.round((s.endedAt - s.startedAt) / 60000)} min)` : ''}${rating}`)
    for (const e of s.exercises) {
      const sets = e.sets.filter((x) => !x.warmup).map((x) => (x.reps ? `${x.weight}×${x.reps}` : `${x.weight}@${x.effort ?? '?'}`))
      lines.push(`- ${ex[e.exerciseId]?.name ?? e.exerciseId}: ${sets.join(', ')}`)
    }
  }
  const tracked = [...new Set(recent.flatMap((s) => s.exercises.map((e) => e.exerciseId)))]
  if (tracked.length) {
    lines.push('', 'BEST EST. 1RM PER EXERCISE (all time):')
    for (const id of tracked) {
      const h = exerciseHistory(d.sessions, id)
      const best = Math.max(...h.map((x) => x.best.e1rm))
      lines.push(`- ${ex[id]?.name ?? id}: ${Math.round(best)} kg`)
    }
    // ready-made series so charts are drawn from exact numbers: the 6 most-trained lifts, best e1RM per session
    const top = tracked
      .map((id) => ({ id, n: recent.filter((s) => s.exercises.some((e) => e.exerciseId === id)).length }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 6)
      .filter((x) => x.n >= 2)
    if (top.length) {
      lines.push('', 'E1RM TREND (date: best estimated 1RM in kg, per session):')
      for (const { id } of top) {
        const pts = exerciseHistory(recent, id)
          .filter((x) => x.best.e1rm > 0)
          .map((x) => `${day(x.session.startedAt)}: ${Math.round(x.best.e1rm)}`)
        lines.push(`- ${ex[id]?.name ?? id}: ${pts.join(', ')}`)
      }
    }
  }
  return lines.join('\n')
}

export type AITarget = 'chatgpt' | 'claude'

// Both services prefill the chat from ?q=. Long logs blow past URL limits, so those go via clipboard only.
const MAX_URL_PROMPT = 6000

// Android packages, so the installed app opens directly (website if it isn't installed)
const ANDROID_APP: Record<AITarget, string> = { chatgpt: 'com.openai.chatgpt', claude: 'com.anthropic.claude' }

/**
 * Must run synchronously inside the tap handler: iOS blocks window.open after an await.
 * Returns whether the prompt fitted in the URL (otherwise the user pastes from clipboard).
 *
 * From the installed (Home Screen) app we never open a new window: the phone would open an in-app
 * browser, hand off to the Claude / ChatGPT app, and leave that browser behind as a blank white screen
 * you had to close to get back. Android launches the app straight from an intent link; iOS navigates
 * directly (the leftover blank window only happens with window.open). A browser tab keeps the new tab.
 */
export function sendToAI(target: AITarget, prompt: string): boolean {
  navigator.clipboard?.writeText(prompt).catch(() => undefined)
  const base = target === 'chatgpt' ? 'https://chatgpt.com/' : 'https://claude.ai/new'
  const fits = prompt.length <= MAX_URL_PROMPT
  const url = fits ? `${base}?q=${encodeURIComponent(prompt)}` : base
  const ua = navigator.userAgent
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (installed && /android/i.test(ua)) {
    const u = new URL(url)
    location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=${ANDROID_APP[target]};S.browser_fallback_url=${encodeURIComponent(url)};end`
  } else if (installed) {
    location.href = url
  } else {
    window.open(url, '_blank', 'noopener')
  }
  return fits
}
