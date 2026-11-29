import type { AppData, Exercise, Session } from '../types'
import { analyzeMuscles } from '../brain/recovery'
import { exerciseHistory, summarize, weeklyStreak } from '../brain/stats'
import { fmtDate } from './format'
import { LB_PER_KG } from './units'

export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ text })
      return 'shared'
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'failed'
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** iOS standalone apps can't reliably download blobs, so prefer the share sheet ("Save to Files"). */
export async function saveFile(name: string, content: string, type: string): Promise<void> {
  const file = new File([content], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const stamp = () => new Date().toISOString().slice(0, 10)

export function exportDataset(d: Partial<AppData>): Promise<void> {
  return saveFile(`hevy-backup-${stamp()}.json`, JSON.stringify({ ...d, exportedAt: new Date().toISOString(), version: 1 }, null, 2), 'application/json')
}

const csvCell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function sessionsCSV(sessions: Session[], exercises: Record<string, Exercise>, unit: 'kg' | 'lb' = 'kg'): string {
  const rows: Array<Array<string | number>> = [
    ['date', 'session', 'exercise', 'set', 'warmup', `weight_${unit}`, 'reps', 'effort_1to5', 'completed_at', 'duration_min'],
  ]
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const dur = s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) : ''
    for (const e of s.exercises) {
      e.sets.forEach((set, i) =>
        rows.push([
          new Date(s.startedAt).toISOString().slice(0, 10),
          s.name,
          exercises[e.exerciseId]?.name ?? e.exerciseId,
          i + 1,
          set.warmup ? 'yes' : 'no',
          unit === 'lb' ? Math.round(set.weight * LB_PER_KG * 10) / 10 : set.weight,
          set.reps,
          set.effort ?? '',
          set.completedAt ? new Date(set.completedAt).toISOString() : '',
          dur,
        ]),
      )
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n')
}

export function exportSessionsCSV(sessions: Session[], exercises: Record<string, Exercise>, unit: 'kg' | 'lb' = 'kg'): Promise<void> {
  return saveFile(`hevy-sessions-${stamp()}.csv`, sessionsCSV(sessions, exercises, unit), 'text/csv')
}

/** Compact, token-friendly training summary an LLM can reason over. */
export const DEFAULT_ASK =
  'Analyse progress, weak points, recovery and volume balance, then give me a concrete plan for next week with sets, reps and target weights.'

/** `ask` is the coaching request (preset or the user's own words); the log below it is always the same. */
export function buildAIPrompt(d: AppData, days: number, ask: string = DEFAULT_ASK): string {
  const now = Date.now()
  const ex = Object.fromEntries(d.exercises.map((e) => [e.id, e]))
  const recent = d.sessions.filter((s) => s.startedAt >= now - days * 864e5).sort((a, b) => a.startedAt - b.startedAt)
  const muscles = analyzeMuscles(d.sessions, ex, now)
  const streak = weeklyStreak(d.sessions, d.profile.weeklyGoal, now)
  const total = summarize(recent)

  const lines: string[] = [
    `You are my strength coach. Below is my gym log from the HEVY app (last ${days} days). Weights in kg.`,
    ask,
    '',
    `PROFILE: goal ${d.profile.weeklyGoal} workouts/week · current streak ${streak.current} weeks (best ${streak.best}) · ${streak.thisWeek} this week`,
    `TOTALS: ${recent.length} sessions · ${total.sets} sets · ${total.reps} reps · ${total.volume} kg volume`,
    '',
    'MUSCLE RECOVERY NOW (freshness %, effective sets last 7d):',
    muscles.map((m) => `${m.name} ${m.pct}% (${m.weeklySets} sets)`).join('; '),
    '',
    'SESSIONS (exercise: weight×reps, or weight@effort where effort is 1-5 closeness to failure, 5 = failure):',
  ]
  for (const s of recent) {
    lines.push(`## ${fmtDate(s.startedAt)} — ${s.name}${s.endedAt ? ` (${Math.round((s.endedAt - s.startedAt) / 60000)} min)` : ''}`)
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
