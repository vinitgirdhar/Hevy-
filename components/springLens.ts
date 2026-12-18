import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'

/**
 * The sliding glass lens used by the tab bar and every segmented switch (iOS 26 style).
 * Touch anywhere and the lens glides under the finger, follows it while you drag, and settles on the
 * option you let go over. Motion is a small spring simulation that writes straight to the DOM each frame
 * (via `paint`), so it never waits on React, never jumps, and stretches from its own real velocity.
 * The highlighted option only changes once the finger is clearly past a boundary, so resting on one
 * doesn't flicker or buzz.
 */

const MAX_STRETCH = 0.14 // a fast lens is at most 14% longer
const HYSTERESIS = 0.12 // fraction of an option past the boundary before the highlight hops
// pulling past an end gives a little and stops: never more than 8px out, however far the finger goes
const give = (over: number) => 8 * (1 - Math.exp(-over / 32))
// springs: [stiffness, damping]. Following the finger is tight and calm; landing overshoots a touch (jelly)
const FOLLOW: [number, number] = [900, 52]
const SETTLE: [number, number] = [420, 26]
const SWELL: [number, number] = [500, 30]

export interface LensFrame {
  /** lens offset from the first option, px */
  x: number
  /** 1 at rest … 1 + MAX_STRETCH when moving fast */
  stretch: number
  /** 0 at rest … 1 while held */
  press: number
}

export interface SpringLensOptions {
  count: number
  index: number
  /** width of one option, px, in the same space as `x` */
  slot: () => number
  /** finger position as a fractional option index (0 = centre of the first) */
  at: (clientX: number) => number
  paint: (f: LensFrame) => void
  onCommit: (i: number) => void
  /** fired when the held lens moves onto another option (haptic tick) */
  onCross?: () => void
  /** element whose size changes should re-place the lens */
  observe?: RefObject<HTMLElement | null>
}

export function useSpringLens(o: SpringLensOptions) {
  const opts = useRef(o)
  opts.current = o
  const [pressed, setPressed] = useState(false)
  const [hover, setHover] = useState(-1)
  const sim = useRef({ x: 0, vx: 0, tx: 0, p: 0, vp: 0, tp: 0, follow: false, raf: 0, last: 0 })
  const drag = useRef<{ over: number } | null>(null)
  const reduced = useRef(false)

  const paint = () => {
    const s = sim.current
    opts.current.paint({ x: s.x, stretch: 1 + Math.min(MAX_STRETCH, Math.abs(s.vx) / 5000), press: s.p })
  }
  const step = (t: number) => {
    const s = sim.current
    const dt = Math.min(1 / 30, (t - s.last) / 1000 || 1 / 60)
    s.last = t
    const [k, c] = s.follow ? FOLLOW : SETTLE
    // a few small steps per frame keep the stiff spring stable on slow frames
    for (let i = 0; i < 4; i++) {
      const h = dt / 4
      s.vx += (k * (s.tx - s.x) - c * s.vx) * h
      s.x += s.vx * h
      s.vp += (SWELL[0] * (s.tp - s.p) - SWELL[1] * s.vp) * h
      s.p += s.vp * h
    }
    const still = Math.abs(s.tx - s.x) < 0.05 && Math.abs(s.vx) < 2 && Math.abs(s.tp - s.p) < 0.002 && Math.abs(s.vp) < 0.02
    if (still) {
      s.x = s.tx
      s.p = s.tp
      s.vx = s.vp = 0
    }
    paint()
    s.raf = still ? 0 : requestAnimationFrame(step)
  }
  const kick = () => {
    const s = sim.current
    if (reduced.current) {
      s.x = s.tx
      s.p = s.tp
      s.vx = s.vp = 0
      return paint()
    }
    if (s.raf) return
    s.last = performance.now()
    s.raf = requestAnimationFrame(step)
  }

  // rest on the selected option: placed instantly on first paint and on resize, glides when it changes
  useLayoutEffect(() => {
    reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches
    const s = sim.current
    const place = () => {
      if (drag.current) return
      s.x = s.tx = opts.current.index * opts.current.slot()
      s.vx = 0
      paint()
    }
    place()
    const el = opts.current.observe?.current
    const ro = el ? new ResizeObserver(place) : null
    if (el) ro!.observe(el)
    return () => {
      ro?.disconnect()
      cancelAnimationFrame(s.raf)
      s.raf = 0
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (drag.current) return
    sim.current.tx = o.index * o.slot()
    sim.current.follow = false
    kick()
  }, [o.index]) // eslint-disable-line react-hooks/exhaustive-deps

  const clampIdx = (i: number) => Math.max(0, Math.min(opts.current.count - 1, i))
  // where the finger asks the lens to be, with a rubber band past either end
  const target = (clientX: number) => {
    const w = opts.current.slot()
    const end = w * (opts.current.count - 1)
    const raw = opts.current.at(clientX) * w
    return raw < 0 ? -give(-raw) : raw > end ? end + give(raw - end) : raw
  }

  const down = (e: PointerEvent) => {
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) // keep the slide when the finger leaves
    } catch {
      // pointer already released (very quick taps): the tap still resolves on pointerup
    }
    const s = sim.current
    s.tx = target(e.clientX)
    s.tp = 1
    s.follow = true
    const over = clampIdx(Math.round(s.tx / opts.current.slot()))
    drag.current = { over }
    setHover(over)
    setPressed(true)
    kick()
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const s = sim.current
    s.tx = target(e.clientX)
    const f = s.tx / opts.current.slot()
    if (f > d.over + 0.5 + HYSTERESIS || f < d.over - 0.5 - HYSTERESIS) {
      d.over = clampIdx(Math.round(f))
      setHover(d.over)
      opts.current.onCross?.()
    }
    kick()
  }
  const release = (commit: boolean) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const to = commit ? d.over : opts.current.index
    const s = sim.current
    s.tx = to * opts.current.slot()
    s.tp = 0
    s.follow = false
    setPressed(false)
    setHover(-1)
    kick()
    if (commit) opts.current.onCommit(to)
  }

  return {
    pressed,
    hover,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: () => release(true),
      onPointerCancel: () => release(false),
    },
  }
}
