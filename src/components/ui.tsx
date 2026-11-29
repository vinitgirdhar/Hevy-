import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { useNav, type Presentation } from '../nav'
import { haptic } from '../lib/haptics'
import { useLiquidGlass } from '../lib/liquidGlass'
import type { RoutineColor } from '../types'

export const ROUTINE_COLORS: Record<RoutineColor, string> = {
  yellow: '#ffd60a',
  green: '#30d158',
  red: '#ff453a',
  blue: '#3d8bff',
  purple: '#bf5af2',
  orange: '#ff9f0a',
  pink: '#ff375f',
  teal: '#40c8e0',
  indigo: '#5e5ce6',
  lime: '#a3e635',
}

export const ModeCtx = createContext<Presentation>('push')

interface NavHeaderProps {
  title?: string
  right?: ReactNode
  onBack?: () => void
}

export function NavHeader({ title, right, onBack }: NavHeaderProps) {
  const mode = useContext(ModeCtx)
  const pop = useNav((s) => s.pop)
  return (
    <>
      {mode === 'sheet' && <div className="grabber" />}
      <div className="topbar">
        <button className="gbtn icon glass" aria-label={mode === 'sheet' ? 'Close' : 'Back'} onClick={onBack ?? pop}>
          {mode === 'sheet' ? <X size={22} /> : <ChevronLeft size={26} />}
        </button>
        <h1>{title}</h1>
        <div style={{ minWidth: 48, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
      </div>
    </>
  )
}

interface RowProps {
  icon?: ReactNode
  label: ReactNode
  sub?: ReactNode
  value?: ReactNode
  chevron?: boolean
  onClick?: () => void
  tone?: 'accent' | 'danger'
  className?: string
  /** iOS-Settings style: icon drawn white on a coloured rounded tile */
  tint?: string
}

export function Row({ icon, label, sub, value, chevron, onClick, tone, className = '', tint }: RowProps) {
  const body = (
    <>
      {icon && (
        <span className="ic">
          {tint ? (
            <span className="tile" style={{ background: tint }}>
              {icon}
            </span>
          ) : (
            icon
          )}
        </span>
      )}
      <span className="label ellipsis">
        {label}
        {sub && <small>{sub}</small>}
      </span>
      {value !== undefined && <span className="value num">{value}</span>}
      {chevron && <ChevronRight size={20} className="chev" />}
    </>
  )
  const cls = `row ${tone ?? ''} ${icon ? '' : 'noicon'} ${className}`
  // rows without an action hold controls (switches, steppers, inputs): a plain container, not a disabled
  // <button>, which would swallow taps on its children (Android Chrome) and nest buttons invalidly
  if (!onClick) return <div className={`${cls} static`}>{body}</div>
  return (
    <button
      className={cls}
      onClick={() => {
        haptic()
        onClick()
      }}
    >
      {body}
    </button>
  )
}

interface SegProps<T extends string> {
  value: T
  options: Array<[T, string]>
  onChange: (v: T) => void
  /** compact pill for the end of a row (cm | ft, kg | lb) */
  size?: 'md' | 'sm'
}

/**
 * Segmented control with a liquid-glass thumb, iOS 26 style.
 * - Tap a segment: the lens springs over to it.
 * - Press and hold anywhere: the lens swells under your finger. Slide and it follows continuously,
 *   hovering over each option (the label under it lights up, with a tick as you cross into it), stretching
 *   with your speed and rubber-banding past the ends. Let go and it settles on the option you're over.
 */
export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: SegProps<T>) {
  const n = options.length
  const sel = Math.max(
    0,
    options.findIndex(([v]) => v === value),
  )
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  useLiquidGlass(thumb, { scale: -22, chroma: 0, border: 0.24, mapBlur: 4, blur: 0, saturate: 1.3, fallbackBlur: 0 })
  // live lens while pressed: position in segments, the option it's over, and a speed stretch
  const [lens, setLens] = useState<{ pos: number; over: number; stretch: number; moving: boolean } | null>(null)
  const g = useRef<{ x: number; lastX: number; lastT: number; over: number; moved: boolean; stretch: number } | null>(null)

  const raw = (clientX: number) => {
    const r = track.current!.getBoundingClientRect()
    return (clientX - r.left) / (r.width / n) - 0.5
  }
  // past either end the lens gives a little and pulls back (rubber band)
  // soft cap: never more than 0.12 of a segment out, however far the finger goes
  const give = (o: number) => 0.12 * (1 - Math.exp(-o / 0.5))
  const band = (p: number) => (p < 0 ? -give(-p) : p > n - 1 ? n - 1 + give(p - (n - 1)) : p)
  const nearest = (p: number) => Math.max(0, Math.min(n - 1, Math.round(p)))

  const pick = (i: number) => {
    const v = options[i][0]
    if (v !== value) onChange(v)
  }

  return (
    <div
      ref={track}
      className={`seg seg-${size} ${lens ? 'pressed' : ''}`}
      role="radiogroup"
      style={{ ['--n' as string]: n }}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId) // keep the slide even when the finger leaves the track
        } catch {
          // pointer already released; the slide still works inside the track
        }
        g.current = { x: e.clientX, lastX: e.clientX, lastT: e.timeStamp, over: sel, moved: false, stretch: 1 }
        haptic()
        // the lens swells where it is; a tap elsewhere is decided on release
        setLens({ pos: sel, over: sel, stretch: 1, moving: false })
      }}
      onPointerMove={(e) => {
        const s = g.current
        if (!s) return
        if (!s.moved && Math.abs(e.clientX - s.x) < 4) return
        s.moved = true
        const dt = Math.max(1, e.timeStamp - s.lastT)
        const speed = Math.abs(e.clientX - s.lastX) / dt // px per ms
        s.lastX = e.clientX
        s.lastT = e.timeStamp
        // stretch along the motion, eased so it breathes rather than jitters
        s.stretch = s.stretch * 0.7 + (1 + Math.min(0.12, speed * 0.12)) * 0.3
        const pos = band(raw(e.clientX))
        const over = nearest(pos)
        if (over !== s.over) {
          s.over = over
          haptic() // tick as the lens crosses onto another option
        }
        setLens({ pos, over, stretch: s.stretch, moving: true })
      }}
      onPointerUp={(e) => {
        const s = g.current
        g.current = null
        setLens(null)
        if (!s) return
        pick(s.moved ? s.over : nearest(raw(e.clientX)))
      }}
      onPointerCancel={() => {
        g.current = null
        setLens(null)
      }}
    >
      <span
        ref={thumb}
        className={`seg-thumb ${lens?.moving ? 'dragging' : ''}`}
        style={{ ['--pos' as string]: lens?.pos ?? sel, ['--stretch' as string]: lens?.stretch ?? 1 }}
        aria-hidden
      />
      {options.map(([v, label], i) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={i === sel}
          className={`${i === sel && !lens ? 'on' : ''} ${lens && i === lens.over ? 'over' : ''}`}
          // the track handles the pointer; keyboard users still get a working button
          onClick={(e) => e.detail === 0 && pick(i)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

interface StepperProps {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}

export function Stepper({ value, min, max, onChange }: StepperProps) {
  return (
    <div className="stepper">
      <button aria-label="Decrease" onClick={() => value > min && onChange(value - 1)}>
        <Minus size={18} />
      </button>
      <b className="num">{value}</b>
      <button aria-label="Increase" onClick={() => value < max && onChange(value + 1)}>
        <Plus size={18} />
      </button>
    </div>
  )
}

interface ToastAction {
  label: string
  onClick: () => void
}

interface ToastState {
  msg?: string
  action?: ToastAction
  key: number
  show: (msg: string, action?: ToastAction) => void
  hide: () => void
}

export const useToast = create<ToastState>()((set) => ({
  key: 0,
  show: (msg, action) => set((s) => ({ msg, action, key: s.key + 1 })),
  hide: () => set({ msg: undefined, action: undefined }),
}))

/** Brief status pill; pass an action (e.g. Undo) to make it tappable for a few seconds. */
export const toast = (msg: string, action?: ToastAction): void => useToast.getState().show(msg, action)

export function Toast() {
  const { msg, action, key, hide } = useToast()
  if (!msg) return null
  return (
    <div key={key} className={`toast glass ${action ? 'has-action' : ''}`} onAnimationEnd={hide}>
      {msg}
      {action && (
        <button
          className="toast-act"
          onClick={() => {
            haptic()
            action.onClick()
            hide()
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  )
}
