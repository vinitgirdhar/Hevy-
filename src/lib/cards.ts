import type { Exercise, Routine, Session } from '../types'
import { sessionPRs, summarize, weeklyStreak } from '../brain/stats'
import { fmtDate, fmtDuration } from './format'
import { fmtVolume, fmtWeight } from './units'
import { drawSticker, muscleSplit, SPLIT_ORDER, type SplitGroup, type StickerInk } from './shareCard'

/**
 * Share cards: one data model (CardModel) drawn six ways on a canvas. Four are full images (WhatsApp,
 * feed posts, anywhere); two are transparent stickers for Instagram / Snapchat stories.
 */
export interface CardModel {
  kicker: string
  title: string
  date: string
  hero: [string, string] // big number, its label
  stats: Array<[string, string]> // label, value (three)
  items: Array<[string, string]> // name, detail
  split: Record<SplitGroup, number>
  records: number
  streak: number
  name: string
  seed: string
}

export type CardStyle = 'aura' | 'noir' | 'receipt' | 'poster' | 'radar' | 'pill'

export const CARD_STYLES: Array<{ id: CardStyle; label: string; sticker: boolean }> = [
  { id: 'aura', label: 'Aura', sticker: false },
  { id: 'noir', label: 'Noir', sticker: false },
  { id: 'receipt', label: 'Receipt', sticker: false },
  { id: 'poster', label: 'Poster', sticker: false },
  { id: 'radar', label: 'Radar sticker', sticker: true },
  { id: 'pill', label: 'Pill sticker', sticker: true },
]

export interface CardTheme {
  accent: string
  colors: [string, string, string]
  ink: StickerInk
}

// ---------- models ----------

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? ''

function bestSet(e: Session['exercises'][number]): string {
  const done = e.sets.filter((s) => s.done && !s.warmup)
  if (!done.length) return `${e.sets.length} sets`
  const top = done.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a))
  if (!top.weight) return top.reps ? `${done.length} × ${top.reps}` : `${done.length} sets`
  return `${fmtWeight(top.weight)} × ${top.reps}`
}

function volumeHero(volume: number, sets: number): [string, string] {
  return volume > 0 ? [fmtVolume(volume), 'Volume lifted'] : [String(sets), 'Sets done']
}

export function sessionCard(s: Session, all: Session[], ex: Record<string, Exercise>, name: string, goal: number): CardModel {
  const sum = summarize([s])
  const records = sessionPRs(s, all).length
  return {
    kicker: 'Workout',
    title: s.name,
    date: fmtDate(s.startedAt, { weekday: 'short', day: 'numeric', month: 'short' }),
    hero: volumeHero(sum.volume, sum.sets),
    stats: [
      ['Time', sum.durationMs ? fmtDuration(sum.durationMs) : '—'],
      ['Sets', String(sum.sets)],
      ['Records', String(records)],
    ],
    items: s.exercises.map((e) => [ex[e.exerciseId]?.name ?? 'Exercise', bestSet(e)]),
    split: muscleSplit(s, ex),
    records,
    streak: weeklyStreak(all, goal, Date.now()).current,
    name: firstName(name),
    seed: s.id,
  }
}

export function routineCard(r: Routine, all: Session[], ex: Record<string, Exercise>, name: string, goal: number): CardModel {
  const sets = r.exercises.reduce((a, e) => a + e.sets, 0)
  // a planned workout reads like a finished one with every set ticked
  const fake: Session = {
    id: r.id,
    name: r.name,
    startedAt: 0,
    exercises: r.exercises.map((e, i) => ({
      id: String(i),
      exerciseId: e.exerciseId,
      sets: Array.from({ length: e.sets }, (_, j) => ({ id: String(j), weight: 0, reps: e.reps, done: true })),
    })),
  } as Session
  return {
    kicker: 'Workout plan',
    title: r.name,
    date: `${r.exercises.length} exercises`,
    hero: [String(sets), 'Sets planned'],
    stats: [
      ['Exercises', String(r.exercises.length)],
      ['Sets', String(sets)],
      ['Time', `~${Math.max(10, Math.round(sets * 2.5))}m`],
    ],
    items: r.exercises.map((e) => [ex[e.exerciseId]?.name ?? 'Exercise', `${e.sets} × ${e.reps}`]),
    split: muscleSplit(fake, ex),
    records: 0,
    streak: weeklyStreak(all, goal, Date.now()).current,
    name: firstName(name),
    seed: r.id,
  }
}

export function dayCard(
  day: number,
  title: string,
  daySessions: Session[],
  all: Session[],
  ex: Record<string, Exercise>,
  name: string,
  goal: number,
): CardModel {
  const sum = summarize(daySessions)
  const merged = { exercises: daySessions.flatMap((s) => s.exercises) } as Session
  const records = daySessions.reduce((a, s) => a + sessionPRs(s, all).length, 0)
  return {
    kicker: daySessions.length ? 'Training day' : 'Rest day',
    title,
    date: fmtDate(day, { day: 'numeric', month: 'short', year: 'numeric' }),
    hero: daySessions.length ? volumeHero(sum.volume, sum.sets) : ['Rest', 'Recovery day'],
    stats: [
      ['Time', sum.durationMs ? fmtDuration(sum.durationMs) : '—'],
      ['Sets', String(sum.sets)],
      ['Reps', String(sum.reps)],
    ],
    items: daySessions.map((s) => {
      const d = summarize([s])
      return [s.name, d.durationMs ? fmtDuration(d.durationMs) : `${d.sets} sets`]
    }),
    split: muscleSplit(merged, ex),
    records,
    streak: weeklyStreak(all, goal, Date.now()).current,
    name: firstName(name),
    seed: String(day),
  }
}

// ---------- drawing ----------

const SANS = '-apple-system, "SF Pro Display", "Helvetica Neue", system-ui, sans-serif'
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace'
type Ctx = CanvasRenderingContext2D

const font = (ctx: Ctx, weight: number, px: number, family = SANS) => (ctx.font = `${weight} ${px}px ${family}`)

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`
/** dark ink on bright colours, white on deep ones */
function onColor(hex: string): string {
  const [r, g, b] = rgb(hex).map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#0b0b0c' : '#ffffff'
}

/** text cut to fit maxW, with an ellipsis */
function fit(ctx: Ctx, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** sets the largest font (down to `min`) at which text fits maxW; big numbers shrink instead of ellipsizing */
function fitFont(ctx: Ctx, text: string, maxW: number, weight: number, max: number, min: number): number {
  let px = max
  for (; px > min; px -= 4) {
    font(ctx, weight, px)
    if (ctx.measureText(text).width <= maxW) return px
  }
  font(ctx, weight, min)
  return min
}

/** the HEVY mark: a flat line that breaks upward */
function logo(ctx: Ctx, x: number, y: number, size: number, color: string): void {
  const k = size / 100
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 8 * k
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x + 20 * k, y + 67 * k)
  ctx.lineTo(x + 52 * k, y + 67 * k)
  ctx.lineTo(x + 80 * k, y + 33 * k)
  ctx.stroke()
  ctx.restore()
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, a))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, w = 2, dash: number[] = []): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = w
  ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

/** splits a title over at most `max` lines at word breaks; the last line is ellipsized */
function wrap(ctx: Ctx, text: string, maxW: number, max: number): string[] {
  const words = text.split(/\s+/)
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width <= maxW || !cur) cur = next
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  if (out.length > max) out.splice(max - 1, out.length, out.slice(max - 1).join(' '))
  return out.map((l) => fit(ctx, l, maxW))
}

function brand(ctx: Ctx, x: number, y: number, color: string, mark: string): void {
  logo(ctx, x - 12, y - 42, 64, mark)
  ctx.fillStyle = color
  font(ctx, 800, 30)
  ctx.textAlign = 'left'
  ctx.fillText('HEVY', x + 58, y)
}

function footer(ctx: Ctx, m: CardModel, x1: number, x2: number, y: number, color: string, dot: string): void {
  font(ctx, 600, 30)
  ctx.textAlign = 'left'
  ctx.fillStyle = dot
  ctx.beginPath()
  ctx.arc(x1 + 8, y - 10, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.fillText(m.streak ? `${m.streak}-week streak` : 'Logged on HEVY', x1 + 30, y)
  if (m.name) {
    ctx.textAlign = 'right'
    ctx.fillText(m.name, x2, y)
  }
}

const CARD_W = 1080
const CARD_H = 1350

function aura(ctx: Ctx, m: CardModel, t: CardTheme): void {
  const [c1, c2, c3] = t.colors
  const x = 0
  const y = 0
  const w = CARD_W
  const h = CARD_H - 120
  // everything outside the rounded card stays transparent, so it drops into a story like a sticker
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 72)
  ctx.clip()
  ctx.fillStyle = '#07070a'
  ctx.fillRect(x, y, w, h)
  glow(ctx, 120, 80, 760, c1, 0.95)
  glow(ctx, 1000, 520, 700, c2, 0.8)
  glow(ctx, 320, 1240, 760, c3, 0.85)
  ctx.fillStyle = 'rgba(12,12,16,0.42)'
  ctx.fillRect(x, y, w, h)
  const sheen = ctx.createLinearGradient(0, y, 0, y + h)
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)')
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.04)')
  sheen.addColorStop(1, 'rgba(255,255,255,0.02)')
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 72)
  ctx.fillStyle = sheen
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 4
  ctx.stroke()

  const L = x + 88
  const R = x + w - 88
  brand(ctx, L, y + 104, '#fff', t.accent)
  font(ctx, 600, 30)
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillText(m.date, R, y + 104)

  ctx.textAlign = 'left'
  ctx.fillStyle = t.accent
  font(ctx, 700, 30)
  ctx.fillText(m.kicker.toUpperCase(), L, y + 210)
  ctx.fillStyle = '#fff'
  font(ctx, 800, 84)
  const title = wrap(ctx, m.title, R - L, 2)
  title.forEach((l, i) => ctx.fillText(l, L, y + 300 + i * 92))
  let cy = y + 300 + (title.length - 1) * 92

  fitFont(ctx, m.hero[0], R - L, 800, 150, 80)
  ctx.fillText(fit(ctx, m.hero[0], R - L), L, cy + 190)
  font(ctx, 500, 32)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.fillText(m.hero[1], L, cy + 244)
  cy += 300

  line(ctx, L, cy, R, cy, 'rgba(255,255,255,0.16)')
  const cw = (R - L) / 3
  m.stats.forEach(([label, value], i) => {
    const sx = L + i * cw
    if (i) line(ctx, sx, cy + 26, sx, cy + 124, 'rgba(255,255,255,0.14)')
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    font(ctx, 500, 28)
    ctx.fillText(label, sx + (i ? 30 : 0), cy + 62)
    ctx.fillStyle = '#fff'
    font(ctx, 700, 46)
    ctx.fillText(fit(ctx, value, cw - 40), sx + (i ? 30 : 0), cy + 118)
  })
  cy += 150
  line(ctx, L, cy, R, cy, 'rgba(255,255,255,0.16)')

  const room = Math.floor((y + h - 120 - cy) / 62)
  const shown = m.items.slice(0, Math.max(0, m.items.length > room ? room - 1 : room))
  shown.forEach(([n, d], i) => {
    const ry = cy + 66 + i * 62
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    font(ctx, 500, 30)
    ctx.fillText(d, R, ry)
    const dw = ctx.measureText(d).width
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fff'
    font(ctx, 600, 32)
    ctx.fillText(fit(ctx, n, R - L - dw - 40), L, ry)
  })
  if (m.items.length > shown.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    font(ctx, 500, 28)
    ctx.textAlign = 'left'
    ctx.fillText(`+${m.items.length - shown.length} more`, L, cy + 66 + shown.length * 62)
  }
  footer(ctx, m, L, R, y + h - 56, 'rgba(255,255,255,0.75)', t.accent)
}

function noir(ctx: Ctx, m: CardModel, t: CardTheme): void {
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, 72)
  ctx.clip()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  glow(ctx, CARD_W, 0, 700, t.accent, 0.22)
  const L = 88
  const R = CARD_W - 88
  brand(ctx, L, 132, '#fff', t.accent)
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  font(ctx, 600, 28)
  ctx.fillText(m.date.toUpperCase(), R, 132)

  ctx.textAlign = 'left'
  ctx.fillStyle = t.accent
  font(ctx, 700, 30)
  ctx.fillText(m.kicker.toUpperCase(), L, 300)
  ctx.fillStyle = '#fff'
  font(ctx, 800, 104)
  const title = wrap(ctx, m.title, R - L, 2)
  title.forEach((l, i) => ctx.fillText(l, L, 410 + i * 110))
  let cy = 410 + (title.length - 1) * 110

  fitFont(ctx, m.hero[0], R - L, 800, 230, 100)
  const g = ctx.createLinearGradient(0, cy + 70, 0, cy + 300)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, '#6b6b70')
  ctx.fillStyle = g
  ctx.fillText(fit(ctx, m.hero[0], R - L), L - 8, cy + 290)
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  font(ctx, 600, 30)
  ctx.fillText(m.hero[1].toUpperCase(), L, cy + 350)
  cy += 420

  m.stats.forEach(([label, value], i) => {
    const ry = cy + i * 104
    line(ctx, L, ry, R, ry, 'rgba(255,255,255,0.14)')
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    font(ctx, 600, 28)
    ctx.fillText(label.toUpperCase(), L, ry + 66)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#fff'
    font(ctx, 700, 50)
    ctx.fillText(value, R, ry + 70)
  })
  cy += m.stats.length * 104
  line(ctx, L, cy, R, cy, 'rgba(255,255,255,0.14)')
  if (m.items.length) {
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    font(ctx, 500, 28)
    const names = m.items.map(([n]) => n).join('  ·  ')
    ctx.fillText(fit(ctx, names, R - L), L, cy + 64)
  }
  footer(ctx, m, L, R, CARD_H - 84, 'rgba(255,255,255,0.7)', t.accent)
}

/** deterministic 0..1 noise from a string, so a card's barcode never changes between renders */
function rand(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const RECEIPT_W = 820
const RECEIPT_PAD = 40
const receiptItems = (m: CardModel) => (m.items.length > 6 ? m.items.slice(0, 5) : m.items)

/** paper height from its rows, so a short workout gets a short receipt */
function receiptHeight(m: CardModel): number {
  const shown = receiptItems(m)
  const rows = Math.max(1, shown.length) * 44 + (m.items.length > shown.length ? 42 : 0)
  const tail = m.streak || m.name ? 38 : 0
  return 762 + rows + tail + 56
}

function receipt(ctx: Ctx, m: CardModel): void {
  const x = RECEIPT_PAD
  const w = RECEIPT_W - RECEIPT_PAD * 2
  const top = RECEIPT_PAD
  const bottom = top + receiptHeight(m)
  const tooth = 22
  ctx.beginPath()
  ctx.moveTo(x, top)
  for (let px = x; px < x + w; px += tooth * 2) {
    ctx.lineTo(px + tooth, top - tooth * 0.7)
    ctx.lineTo(Math.min(px + tooth * 2, x + w), top)
  }
  ctx.lineTo(x + w, bottom)
  for (let px = x + w; px > x; px -= tooth * 2) {
    ctx.lineTo(px - tooth, bottom + tooth * 0.7)
    ctx.lineTo(Math.max(px - tooth * 2, x), bottom)
  }
  ctx.closePath()
  ctx.fillStyle = '#f7f4ec'
  ctx.fill()

  const ink = '#1b1a17'
  const soft = 'rgba(27,26,23,0.55)'
  const L = x + 56
  const R = x + w - 56
  const mid = x + w / 2
  logo(ctx, mid - 50, top + 20, 100, ink)
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
  font(ctx, 800, 44, MONO)
  ctx.fillText('HEVY', mid, top + 166)
  font(ctx, 500, 24, MONO)
  ctx.fillStyle = soft
  ctx.fillText(`${m.kicker.toUpperCase()} RECEIPT`, mid, top + 206)
  ctx.fillText(`${m.date.toUpperCase()}  ·  NO.${m.seed.replace(/\W/g, '').slice(-6).toUpperCase().padStart(6, '0')}`, mid, top + 242)

  let cy = top + 286
  const dash = () => {
    line(ctx, L, cy, R, cy, 'rgba(27,26,23,0.45)', 2, [10, 8])
    cy += 52
  }
  const row = (a: string, b: string, size = 26, weight = 500, color = ink) => {
    font(ctx, weight, size, MONO)
    ctx.fillStyle = color
    ctx.textAlign = 'right'
    ctx.fillText(b, R, cy)
    const bw = ctx.measureText(b).width
    ctx.textAlign = 'left'
    ctx.fillText(fit(ctx, a, R - L - bw - 24), L, cy)
    cy += size + 18
  }
  dash()
  const shown = receiptItems(m)
  if (!shown.length) row('REST & RECOVER', '1', 26)
  shown.forEach(([n, d]) => row(n.toUpperCase(), d.toUpperCase()))
  if (m.items.length > shown.length) row(`+${m.items.length - shown.length} MORE`, '', 24, 500, soft)
  cy += 4
  dash()
  m.stats.forEach(([a, b]) => row(a.toUpperCase(), b.toUpperCase(), 26, 500, soft))
  cy += 6
  row(m.hero[1].toUpperCase(), m.hero[0].toUpperCase(), 40, 800)
  cy += 4
  dash()

  const rnd = rand(m.seed)
  const bh = 86
  let bx = L + 30
  while (bx < R - 30) {
    const bw = 2 + Math.floor(rnd() * 3) * 2
    if (rnd() > 0.35) {
      ctx.fillStyle = ink
      ctx.fillRect(bx, cy - 20, bw, bh)
    }
    bx += bw + 3 + Math.floor(rnd() * 3) * 2
  }
  cy += bh + 30
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
  font(ctx, 700, 26, MONO)
  ctx.fillText('THANK YOU FOR LIFTING', mid, cy)
  font(ctx, 500, 22, MONO)
  ctx.fillStyle = soft
  const tail = [m.streak ? `${m.streak}-WEEK STREAK` : '', m.name.toUpperCase()].filter(Boolean).join('  ·  ')
  if (tail) ctx.fillText(tail, mid, cy + 38)
}

function poster(ctx: Ctx, m: CardModel, t: CardTheme): void {
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, 72)
  ctx.clip()
  ctx.fillStyle = t.accent
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  const sh = ctx.createLinearGradient(0, 0, CARD_W, CARD_H)
  sh.addColorStop(0, 'rgba(255,255,255,0.22)')
  sh.addColorStop(0.5, 'rgba(255,255,255,0)')
  sh.addColorStop(1, 'rgba(0,0,0,0.18)')
  ctx.fillStyle = sh
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  const ink = onColor(t.accent)
  const faint = rgba(ink, 0.6)

  // the body-area split as a big faint hexagon behind everything
  const cx = CARD_W - 200
  const cy0 = CARD_H - 470
  const Rr = 360
  const n = SPLIT_ORDER.length
  const max = Math.max(1, ...SPLIT_ORDER.map((g) => m.split[g]))
  const pt = (i: number, r: number): [number, number] => {
    const a = -Math.PI * (2 / 3) + (i * Math.PI * 2) / n
    return [cx + Math.cos(a) * r, cy0 + Math.sin(a) * r]
  }
  ctx.save()
  ctx.strokeStyle = rgba(ink, 0.12)
  ctx.lineWidth = 3
  for (let ring = 1; ring <= 3; ring++) {
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const [px, py] = pt(i % n, (Rr * ring) / 3)
      if (i) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    }
    ctx.stroke()
  }
  ctx.beginPath()
  SPLIT_ORDER.forEach((g, i) => {
    const [px, py] = pt(i, Rr * Math.max(0.06, m.split[g] / max))
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  })
  ctx.closePath()
  ctx.fillStyle = rgba(ink, 0.1)
  ctx.fill()
  ctx.restore()

  const L = 80
  const R = CARD_W - 80
  brand(ctx, L, 120, ink, ink)
  ctx.textAlign = 'right'
  ctx.fillStyle = faint
  font(ctx, 700, 28)
  ctx.fillText(m.date.toUpperCase(), R, 120)

  // the title, as big as fits, stacked
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  const words = m.title.toUpperCase()
  let size = 220
  let lines: string[] = []
  // the title block must end above the kicker + hero (hero baseline at CARD_H - 420, 150px tall)
  const budget = CARD_H - 420 - 150 - 90 - 250
  for (; size >= 80; size -= 10) {
    font(ctx, 900, size)
    lines = wrap(ctx, words, R - L, 3)
    if (lines.every((l) => !l.endsWith('…')) && size * 0.82 + (lines.length - 1) * size * 0.92 <= budget) break
  }
  lines.forEach((l, i) => ctx.fillText(l, L - 6, 250 + size * 0.82 + i * size * 0.92))
  let cy = 250 + size * 0.82 + (lines.length - 1) * size * 0.92

  ctx.fillStyle = faint
  font(ctx, 700, 30)
  ctx.fillText(m.kicker.toUpperCase(), L, cy + 80)

  cy = CARD_H - 420
  ctx.fillStyle = ink
  fitFont(ctx, m.hero[0], R - L, 900, 150, 80)
  ctx.fillText(fit(ctx, m.hero[0], R - L), L - 4, cy)
  ctx.fillStyle = faint
  font(ctx, 700, 30)
  ctx.fillText(m.hero[1].toUpperCase(), L, cy + 52)

  const sy = CARD_H - 250
  line(ctx, L, sy, R, sy, rgba(ink, 0.35), 3)
  const cw = (R - L) / 3
  m.stats.forEach(([label, value], i) => {
    const sx = L + i * cw
    ctx.textAlign = 'left'
    ctx.fillStyle = faint
    font(ctx, 700, 26)
    ctx.fillText(label.toUpperCase(), sx, sy + 56)
    ctx.fillStyle = ink
    font(ctx, 800, 52)
    ctx.fillText(fit(ctx, value, cw - 24), sx, sy + 120)
  })
  footer(ctx, m, L, R, CARD_H - 56, ink, ink)
}

function pill(ctx: Ctx, m: CardModel, t: CardTheme): void {
  const W = 1080
  const H = 400
  ctx.clearRect(0, 0, W, H)
  const x = 40
  const y = 60
  const w = W - 80
  const h = 280
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 14
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, h / 2)
  ctx.fillStyle = 'rgba(16,16,20,0.86)'
  ctx.fill()
  ctx.restore()
  const sheen = ctx.createLinearGradient(0, y, 0, y + h)
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)')
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.02)')
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, h / 2)
  ctx.fillStyle = sheen
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'
  ctx.lineWidth = 2
  ctx.stroke()

  const r = 100
  const cx = x + 40 + r
  const cy = y + h / 2
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  g.addColorStop(0, t.colors[0])
  g.addColorStop(1, t.accent)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  logo(ctx, cx - 72, cy - 74, 144, onColor(t.accent))

  const L = cx + r + 44
  const Rr = x + w - 90
  ctx.textAlign = 'left'
  ctx.fillStyle = t.accent
  font(ctx, 700, 28)
  ctx.fillText(m.kicker.toUpperCase(), L, cy - 58)
  ctx.fillStyle = '#fff'
  font(ctx, 800, 64)
  ctx.fillText(fit(ctx, m.title, Rr - L), L, cy + 12)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  font(ctx, 500, 36)
  // "7,350 kg · 1h 2m · 18 sets": hero only when it carries a unit, zero counts dropped
  const bits = [/\D/.test(m.hero[0]) ? m.hero[0] : '', ...m.stats.map(([k, v]) => (k === 'Time' ? v : v === '0' ? '' : `${v} ${k.toLowerCase()}`))]
  ctx.fillText(fit(ctx, bits.filter(Boolean).slice(0, 3).join('  ·  '), Rr - L), L, cy + 72)
}

/** Draw one style of card onto the canvas (sizes it too). Every style is a transparent PNG cut to its own shape. */
export function drawCard(canvas: HTMLCanvasElement, style: CardStyle, m: CardModel, t: CardTheme): void {
  if (style === 'radar') return drawSticker(canvas, { stats: m.stats, records: m.records, split: m.split }, t.ink, t.accent)
  canvas.width = style === 'receipt' ? RECEIPT_W : CARD_W
  canvas.height = style === 'pill' ? 400 : style === 'receipt' ? receiptHeight(m) + RECEIPT_PAD * 2 : style === 'aura' ? CARD_H - 120 : CARD_H
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'alphabetic'
  ;({ aura, noir, receipt, poster, pill })[style](ctx, m, t)
}
