import { createContext, useContext, type ReactNode } from 'react'
import { create } from 'zustand'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { useNav, type Presentation } from '../nav'
import { haptic } from '../lib/haptics'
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
}

export function Segmented<T extends string>({ value, options, onChange }: SegProps<T>) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button
          key={v}
          className={v === value ? 'on' : ''}
          onClick={() => {
            haptic()
            onChange(v)
          }}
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
