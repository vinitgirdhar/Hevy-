import type { Exercise, MuscleId, Session } from '../types'
import { sessionPRs, summarize } from '../brain/stats'
import { fmtDate } from './format'
import { fmtVolume } from './units'

/** Ink colour: white for dark photos, black for bright ones. Background is always transparent. */
export type StickerInk = 'light' | 'dark'

export type SplitGroup = 'Back' | 'Legs' | 'Chest' | 'Arms' | 'Core' | 'Shoulders'

// Clockwise from top-left, matching a clock-face read: Back, Legs, Chest, Arms, Core, Shoulders.
export const SPLIT_ORDER: SplitGroup[] = ['Back', 'Legs', 'Chest', 'Arms', 'Core', 'Shoulders']

const GROUP_OF: Record<MuscleId, SplitGroup> = {
  chest: 'Chest',
  'upper-back': 'Back',
  trapezius: 'Back',
  'lower-back': 'Back',
  deltoids: 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  forearm: 'Arms',
  quadriceps: 'Legs',
  hamstring: 'Legs',
  gluteal: 'Legs',
  adductors: 'Legs',
  calves: 'Legs',
  abs: 'Core',
  obliques: 'Core',
}

/** Effective working sets per body area (secondary muscles count half). */
export function muscleSplit(session: Session, exercises: Record<string, Exercise>): Record<SplitGroup, number> {
  const out = Object.fromEntries(SPLIT_ORDER.map((g) => [g, 0])) as Record<SplitGroup, number>
  for (const e of session.exercises) {
    const ex = exercises[e.exerciseId]
    if (!ex) continue
    const sets = e.sets.filter((s) => s.done && !s.warmup).length
    for (const m of ex.primary) out[GROUP_OF[m]] += sets
    for (const m of ex.secondary) out[GROUP_OF[m]] += sets * 0.5
  }
  return out
}

export interface StickerData {
  title: string
  date: string
  duration: string
  volume: string
  records: number
  sets: number
  split: Record<SplitGroup, number>
}

export function stickerData(session: Session, all: Session[], exercises: Record<string, Exercise>): StickerData {
  const sum = summarize([session])
  const mins = Math.round(sum.durationMs / 60000)
  return {
    title: session.name,
    date: fmtDate(session.startedAt, { weekday: 'short', day: 'numeric', month: 'short' }),
    duration: mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}min` : `${mins}min`,
    volume: fmtVolume(sum.volume),
    records: sessionPRs(session, all).length,
    sets: sum.sets,
    split: muscleSplit(session, exercises),
  }
}

const W = 1080
const H = 1060
const FONT = '-apple-system, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif'

interface Ink {
  text: string
  sub: string
  grid: string
  shadow: string
}

const INKS: Record<StickerInk, Ink> = {
  light: { text: '#ffffff', sub: 'rgba(255,255,255,0.92)', grid: 'rgba(255,255,255,0.16)', shadow: 'rgba(0,0,0,0.35)' },
  dark: { text: '#0b0b0c', sub: 'rgba(11,11,12,0.85)', grid: 'rgba(11,11,12,0.16)', shadow: 'rgba(255,255,255,0.35)' },
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

function medal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#d9a521'
  ctx.beginPath()
  ctx.moveTo(x - r * 0.5, y + r * 0.55)
  ctx.lineTo(x - r * 0.8, y + r * 1.6)
  ctx.lineTo(x - r * 0.28, y + r * 1.35)
  ctx.lineTo(x, y + r * 1.75)
  ctx.lineTo(x + r * 0.28, y + r * 1.35)
  ctx.lineTo(x + r * 0.8, y + r * 1.6)
  ctx.lineTo(x + r * 0.5, y + r * 0.55)
  ctx.fill()
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r)
  g.addColorStop(0, '#ffe58a')
  g.addColorStop(1, '#f2b622')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/**
 * Story sticker on a fully transparent canvas: stats row + hexagonal radar whose spikes show where the sets went.
 * Thin type, hairline grid, one accent stroke — meant to sit on a gym photo.
 */
export function drawSticker(canvas: HTMLCanvasElement, d: StickerData, ink: StickerInk, accent: string): void {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const k = INKS[ink]
  ctx.clearRect(0, 0, W, H)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = k.shadow
  ctx.shadowBlur = 14

  // stats row
  const cols: Array<[string, string]> = [
    ['Duration', d.duration],
    ['Volume', d.volume],
    ['Records', String(d.records)],
  ]
  cols.forEach(([label, value], i) => {
    const x = W / 2 + (i - 1) * 350
    ctx.fillStyle = k.sub
    ctx.font = `400 46px ${FONT}`
    ctx.fillText(label, x, 92)
    ctx.fillStyle = k.text
    ctx.font = `600 60px ${FONT}`
    if (i === 2 && d.records > 0) {
      const w = ctx.measureText(value).width
      ctx.fillText(value, x - 30, 168)
      medal(ctx, x - 30 + w / 2 + 44, 146, 22)
    } else ctx.fillText(value, x, 168)
  })

  // radar
  const cx = W / 2
  const cy = 620
  const R = 300
  const n = SPLIT_ORDER.length
  const ang = (i: number) => -Math.PI * (2 / 3) + (i * Math.PI * 2) / n // Back top-left, clockwise
  const pt = (i: number, r: number): [number, number] => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r]

  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = k.grid
  ctx.lineWidth = 2
  for (let ring = 1; ring <= 5; ring++) {
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const [x, y] = pt(i % n, (R * ring) / 5)
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.stroke()
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, R)
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  // data polygon: linear radius so a focused day reads as sharp spikes
  const max = Math.max(1, ...SPLIT_ORDER.map((g) => d.split[g]))
  const pts = SPLIT_ORDER.map((g, i) => pt(i, R * Math.max(0.05, d.split[g] / max)))
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, R)
  fill.addColorStop(0, rgba(accent, 0.05))
  fill.addColorStop(1, rgba(accent, 0.38))
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineJoin = 'miter'
  ctx.miterLimit = 12
  ctx.lineWidth = 6
  ctx.strokeStyle = accent
  ctx.shadowColor = rgba(accent, 0.55)
  ctx.shadowBlur = 18
  ctx.stroke()

  // labels
  ctx.shadowColor = k.shadow
  ctx.shadowBlur = 14
  ctx.fillStyle = k.sub
  ctx.font = `400 44px ${FONT}`
  ctx.textBaseline = 'middle'
  SPLIT_ORDER.forEach((g, i) => {
    const c = Math.cos(ang(i))
    const s = Math.sin(ang(i))
    ctx.textAlign = Math.abs(c) > 0.9 ? (c > 0 ? 'left' : 'right') : 'center'
    const [x, y] = pt(i, R + (Math.abs(c) > 0.9 ? 26 : 58))
    ctx.fillText(g, x, y + (Math.abs(c) > 0.9 ? 0 : s * 4))
  })
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render image'))), 'image/png'))
}
