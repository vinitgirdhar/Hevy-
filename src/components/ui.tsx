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
  return (
    <button
      className={`row ${tone ?? ''} ${icon ? '' : 'noicon'} ${className}`}
      onClick={() => {
        if (onClick) haptic()
        onClick?.()
      }}
      disabled={!onClick}
      style={!onClick ? { cursor: 'default' } : undefined}
    >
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
 * Segmented control with a liquid-glass thumb that slides to the choice. Tap a segment, or press and
 * slide your finger along it: the thumb swells under your finger, follows it and settles on release.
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
  // live finger position in segments (0 … n-1) while pressed
  const [drag, setDrag] = useState<number | null>(null)
  const down = useRef<{ x: number; moved: boolean } | null>(null)

  const at = (clientX: number) => {
    const r = track.current!.getBoundingClientRect()
    const w = r.width / n
    return Math.max(0, Math.min(n - 1, (clientX - r.left) / w - 0.5))
  }
  const pick = (i: number) => {
    const v = options[i][0]
    if (v !== value) {
      haptic()
      onChange(v)
    }
  }

  return (
    <div
      ref={track}
      className={`seg seg-${size} ${drag !== null ? 'pressed' : ''}`}
      role="radiogroup"
      style={{ ['--n' as string]: n }}
      onPointerDown={(e) => {
        down.current = { x: e.clientX, moved: false }
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag(sel)
      }}
      onPointerMove={(e) => {
        const d = down.current
        if (!d) return
        if (!d.moved && Math.abs(e.clientX - d.x) < 6) return
        d.moved = true
        setDrag(at(e.clientX))
      }}
      onPointerUp={(e) => {
        const d = down.current
        down.current = null
        setDrag(null)
        if (d) pick(Math.round(at(e.clientX)))
      }}
      onPointerCancel={() => {
        down.current = null
        setDrag(null)
      }}
    >
      <span
        ref={thumb}
        className={`seg-thumb ${drag !== null && down.current?.moved ? 'dragging' : ''}`}
        style={{ ['--pos' as string]: drag ?? sel }}
        aria-hidden
      />
      {options.map(([v, label], i) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={i === sel}
          className={i === sel ? 'on' : ''}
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
