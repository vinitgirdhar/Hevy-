import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { haptic } from '../lib/haptics'

export interface SwipeAction {
  label: string
  icon: ReactNode
  color: string
  onTrigger: () => void
  /** Row slides away and collapses before the action runs (delete). */
  destructive?: boolean
}

interface Props {
  /** Revealed by swiping right (leading edge). */
  start?: SwipeAction
  /** Revealed by swiping left (trailing edge). */
  end?: SwipeAction
  className?: string
  style?: CSSProperties
  children: ReactNode
}

const OPEN = 128 // px the row rests at when an action is revealed (pill + gap)
const GAP = 10 // space between the sliding row and the action pill
const DECIDE = 8 // px before we decide horizontal swipe vs vertical scroll
// Rows live inside zoomed content (.scroll > * { zoom: 0.9 }); divide finger travel so the row tracks 1:1.
const CONTENT_ZOOM = 0.9

// Only one row open at a time, like iOS lists.
let closeOpenRow: (() => void) | null = null

/**
 * iOS-style swipe actions. Short swipe reveals a button; a long swipe (past ~45% of the width) commits it.
 * Destructive actions slide the row out and collapse its height before running.
 *
 * Perf: while the finger moves, nothing re-renders — transforms are written straight to the DOM once per
 * animation frame. React state only changes at rest points (open / closed / committed).
 */
export function SwipeRow({ start, end, className = '', style, children }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const sides = { start: useRef<HTMLDivElement>(null), end: useRef<HTMLDivElement>(null) }
  const drag = useRef<{ x: number; y: number; base: number; axis?: 'x' | 'y'; moved: boolean; last: number } | null>(null)
  const pos = useRef(0) // live offset
  const armedRef = useRef(false)
  const frame = useRef(0)
  const [, force] = useState(0) // re-render only to sync rest states
  const [height, setHeight] = useState<number | 'auto'>('auto')

  const width = () => wrap.current?.offsetWidth ?? 360

  /** Write the visual state for offset x directly to the DOM. */
  const paint = (x: number, animate: boolean) => {
    const c = content.current
    if (c) {
      c.style.transition = animate ? '' : 'none'
      c.style.transform = x ? `translate3d(${x}px,0,0)` : ''
      c.classList.toggle('moved', x !== 0)
    }
    for (const side of ['start', 'end'] as const) {
      const bg = sides[side].current
      if (!bg) continue
      const shown = side === 'start' ? x > 0 : x < 0
      const amount = Math.abs(x)
      bg.style.opacity = shown ? '1' : '0'
      bg.style.pointerEvents = shown ? 'auto' : 'none'
      bg.classList.toggle('armed', shown && armedRef.current)
      const btn = bg.firstElementChild as HTMLElement | null
      if (btn) {
        btn.style.transition = animate ? '' : 'none'
        btn.style.width = `${Math.max(0, amount - GAP)}px`
        btn.style.opacity = String(Math.min(1, amount / 60))
        btn.style.transform = `scale(${Math.min(1, 0.85 + amount / (OPEN * 6))})`
      }
    }
  }

  const settle = (x: number) => {
    pos.current = x
    paint(x, true)
    force((n) => n + 1)
  }
  const close = () => {
    armedRef.current = false
    settle(0)
  }

  const commit = (action: SwipeAction, dir: 1 | -1) => {
    haptic()
    if (closeOpenRow === close) closeOpenRow = null
    if (action.destructive) {
      settle(dir * width() * 1.1)
      setHeight(wrap.current?.offsetHeight ?? 0)
      requestAnimationFrame(() => requestAnimationFrame(() => setHeight(0)))
      setTimeout(action.onTrigger, 420)
    } else {
      settle(dir * width())
      setTimeout(() => {
        action.onTrigger()
        close()
      }, 220)
    }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
    drag.current = { x: e.clientX, y: e.clientY, base: pos.current, moved: false, last: pos.current }
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.axis) {
      if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (d.axis === 'y') return
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // pointer may already be released
      }
    }
    if (d.axis !== 'x') return
    d.moved = true
    let next = d.base + dx / CONTENT_ZOOM
    if ((next > 0 && !start) || (next < 0 && !end)) next *= 0.18 // rubber-band where there is no action
    pos.current = next
    const isArmed = Math.abs(next) > width() * 0.45 && !!(next > 0 ? start : end)
    if (isArmed !== armedRef.current) {
      armedRef.current = isArmed
      haptic()
    }
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        paint(pos.current, false)
      })
  }

  const onUp = () => {
    const d = drag.current
    drag.current = null
    cancelAnimationFrame(frame.current)
    frame.current = 0
    if (!d?.moved) return
    const x = pos.current
    const action = x > 0 ? start : end
    if (armedRef.current && action) return commit(action, x > 0 ? 1 : -1)
    if (action && Math.abs(x) > OPEN * 0.6) {
      settle(x > 0 ? OPEN : -OPEN)
      closeOpenRow = close
    } else close()
  }

  // swallow the click that follows a swipe so the row doesn't also open
  const onClickCapture = (e: MouseEvent) => {
    if (pos.current !== 0 || drag.current?.moved) {
      e.stopPropagation()
      e.preventDefault()
      if (!armedRef.current) close()
    }
  }

  const reveal = (action: SwipeAction | undefined, side: 'start' | 'end') => {
    if (!action) return null
    return (
      <div ref={sides[side]} className={`swipe-bg ${side}`} style={{ opacity: 0, pointerEvents: 'none' }}>
        <button className="swipe-act" style={{ background: action.color, width: 0 }} onClick={() => commit(action, side === 'start' ? 1 : -1)} aria-label={action.label}>
          {action.icon}
          <span>{action.label}</span>
        </button>
      </div>
    )
  }

  return (
    <div
      ref={wrap}
      className={`swipe ${className}`}
      style={{ ...style, height, transition: height === 'auto' ? undefined : 'height .32s var(--ios), opacity .32s', opacity: height === 0 ? 0 : 1 }}
    >
      {reveal(start, 'start')}
      {reveal(end, 'end')}
      <div ref={content} className="swipe-content" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClickCapture={onClickCapture}>
        {children}
      </div>
    </div>
  )
}
