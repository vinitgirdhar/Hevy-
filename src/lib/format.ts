import { EFFORT } from '../brain/effort'
import { fmtWeight } from './units'
// crypto.randomUUID needs a secure context; LAN http testing on iPhone isn't one.
export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export function fmtNum(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

export function fmtDuration(ms: number): string {
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m}m`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function fmtRest(ms?: number): string {
  if (!ms) return '--'
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

export function fmtDate(t: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  return new Date(t).toLocaleDateString('en-GB', opts)
}

export function fmtTime(t: number): string {
  return new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function ago(t: number, now = Date.now()): string {
  const h = (now - t) / 36e5
  if (h < 1) return 'just now'
  if (h < 24) return `${Math.floor(h)}h ago`
  const d = Math.floor(h / 24)
  if (d < 30) return d === 1 ? 'yesterday' : `${d}d ago`
  if (d < 365) return `${Math.floor(d / 30)}mo ago`
  return `${Math.floor(d / 365)}y ago`
}

/** "1 session" / "3 sessions" */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** "40 kg × 10", "40 kg · Failure", "BW × 12" */
export function fmtSet(set: { weight: number; reps: number; effort?: 1 | 2 | 3 | 4 | 5 }): string {
  const w = set.weight > 0 ? fmtWeight(set.weight) : 'BW'
  if (set.reps > 0) return `${w} × ${set.reps}${set.effort ? ` · ${EFFORT[set.effort].label}` : ''}`
  return set.effort ? `${w} · ${EFFORT[set.effort].label}` : w
}
