import { useEffect, useRef, useState, type ReactNode } from 'react'
import { haptic, tick } from './haptics'

const HOLD_MS = 300 // press this long, without moving, to pick a row up
const SLOP = 8 // px of finger movement that still counts as "holding still"
const SETTLE_MS = 240 // the dropped row easing into its slot
const EDGE = 70 // px from the scroller's edge where dragging scrolls the list
const MAX_SCROLL = 14 // px per frame at the very edge

interface Props<T> {
  items: T[]
  keyOf: (item: T, i: number) => string
  render: (item: T, i: number) => ReactNode
  onMove: (from: number, to: number) => void
  className?: string
}

type Phase = 'drag' | 'settle'

/** Nearest ancestor that scrolls vertically (the list auto-scrolls it near its edges). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p
  }
  return document.scrollingElement as HTMLElement | null
}
interface Drag {
  from: number
  to: number
  /** finger travel, scroll included, in px */
  dy: number
  /** row pitch in px */
  h: number
  phase: Phase
}

/**
 * A list you rearrange by press-and-hold, iOS style: the row lifts with a soft spring and a haptic tap,
 * glides under the finger while the others slide out of its way, the list scrolls when you near an edge,
 * and on release the row eases into its slot before the new order commits, so nothing jumps.
 * A quick tap or a scroll/swipe that moves straight away is left alone, so rows keep their own actions.
 */
export function HoldReorder<T>({ items, keyOf, render, onMove, className = '' }: Props<T>) {
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDragState] = useState<Drag | null>(null)
  const [frozen, setFrozen] = useState(false) // one frame with no transitions while the new order lands
  const live = useRef<Drag | null>(null)
  const press = useRef<{ i: number; x: number; y: number; timer: number } | null>(null)
  const finger = useRef({ y: 0, startY: 0, startScroll: 0 })
  const scroller = useRef<HTMLElement | null>(null)
  const raf = useRef(0)
  const justDropped = useRef(false)
  const moveCb = useRef(onMove)
  moveCb.current = onMove
  const count = useRef(items.length)
  count.current = items.length

  const set = (d: Drag | null) => {
    live.current = d
    setDragState(d)
  }

  useEffect(() => {
    const el = box.current
    if (!el) return
    const rowAt = (t: EventTarget | null) => (t instanceof Element ? (t.closest('[data-hold-i]') as HTMLElement | null) : null)
    const scrollTop = () => scroller.current?.scrollTop ?? 0

    // recompute the held row's place from the finger and the scroll position
    const update = () => {
      const d = live.current
      if (!d || d.phase !== 'drag') return
      const f = finger.current
      const dy = f.y - f.startY + (scrollTop() - f.startScroll)
      const to = Math.max(0, Math.min(count.current - 1, d.from + Math.round(dy / d.h)))
      if (to !== d.to) tick()
      set({ ...d, dy, to })
    }
    // near the top or bottom of the scroller, keep scrolling while the finger rests there
    const autoScroll = () => {
      const sc = scroller.current
      const d = live.current
      if (!sc || !d || d.phase !== 'drag') return
      // the page scroller's own rect moves with the scroll: use the viewport for it
      const r = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect()
      const y = finger.current.y
      const v = y < r.top + EDGE ? -((r.top + EDGE - y) / EDGE) : y > r.bottom - EDGE ? (y - (r.bottom - EDGE)) / EDGE : 0
      if (v) {
        sc.scrollTop += Math.max(-1, Math.min(1, v)) * MAX_SCROLL
        update()
      }
      raf.current = requestAnimationFrame(autoScroll)
    }

    const cancelPress = () => {
      if (press.current) clearTimeout(press.current.timer)
      press.current = null
    }
    const start = (x: number, y: number, target: EventTarget | null) => {
      if (live.current) return
      const row = rowAt(target)
      if (!row) return
      const i = Number(row.dataset.holdI)
      cancelPress()
      press.current = {
        i,
        x,
        y,
        timer: window.setTimeout(() => {
          const r = row.getBoundingClientRect()
          const next = row.nextElementSibling?.getBoundingClientRect()
          scroller.current = scrollParent(el)
          finger.current = { y, startY: y, startScroll: scrollTop() }
          haptic()
          set({ from: i, to: i, dy: 0, h: next ? next.top - r.top : r.height, phase: 'drag' })
          press.current = null
          cancelAnimationFrame(raf.current)
          raf.current = requestAnimationFrame(autoScroll)
        }, HOLD_MS),
      }
    }
    const moveTo = (x: number, y: number) => {
      const p = press.current
      if (p && (Math.abs(x - p.x) > SLOP || Math.abs(y - p.y) > SLOP)) cancelPress() // a scroll or swipe: not a hold
      if (!live.current) return
      finger.current.y = y
      update()
    }
    const end = () => {
      cancelPress()
      cancelAnimationFrame(raf.current)
      const d = live.current
      if (!d || d.phase !== 'drag') return
      justDropped.current = true // swallow the click that follows the drop
      setTimeout(() => (justDropped.current = false), 60)
      // ease the row into its new slot first…
      set({ ...d, phase: 'settle', dy: (d.to - d.from) * d.h })
      window.setTimeout(() => {
        // …then commit the order with transitions off for a frame, so every row is already where it lands
        setFrozen(true)
        if (d.to !== d.from) moveCb.current(d.from, d.to)
        set(null)
        if (d.to !== d.from) tick()
        requestAnimationFrame(() => requestAnimationFrame(() => setFrozen(false)))
      }, SETTLE_MS)
    }

    const onTouchStart = (e: TouchEvent) => start(e.touches[0].clientX, e.touches[0].clientY, e.target)
    const onTouchMove = (e: TouchEvent) => {
      if (live.current) e.preventDefault() // a lifted row moves; the page stays still
      moveTo(e.touches[0].clientX, e.touches[0].clientY)
    }
    const onMouseDown = (e: MouseEvent) => e.button === 0 && start(e.clientX, e.clientY, e.target)
    const onMouseMove = (e: MouseEvent) => moveTo(e.clientX, e.clientY)
    const onClick = (e: MouseEvent) => {
      if (!justDropped.current) return
      e.preventDefault()
      e.stopPropagation()
    }
    const onContext = (e: Event) => (press.current || live.current ? e.preventDefault() : undefined) // no long-press menu
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    el.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', end)
    el.addEventListener('click', onClick, true)
    el.addEventListener('contextmenu', onContext)
    return () => {
      cancelPress()
      cancelAnimationFrame(raf.current)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', end)
      el.removeEventListener('click', onClick, true)
      el.removeEventListener('contextmenu', onContext)
    }
  }, [])

  // while one row is held: it follows the finger, and the rows it has passed shift a slot to make room
  const offset = (i: number) => {
    if (!drag) return 0
    if (i === drag.from) return drag.dy
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.h
    if (drag.from > drag.to && i < drag.from && i >= drag.to) return drag.h
    return 0
  }

  return (
    <div ref={box} className={`hold-list ${drag ? 'holding' : ''} ${frozen ? 'frozen' : ''} ${className}`}>
      {items.map((item, i) => {
        const held = drag?.from === i
        return (
          <div
            key={keyOf(item, i)}
            data-hold-i={i}
            className={`hold-row ${held ? `lifted ${drag.phase}` : ''}`}
            style={drag ? { transform: `translate3d(0, ${offset(i)}px, 0)` } : undefined}
          >
            <div className="hold-card">{render(item, i)}</div>
          </div>
        )
      })}
    </div>
  )
}
