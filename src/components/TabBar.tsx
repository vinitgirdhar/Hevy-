import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Dumbbell, LayoutList, PersonStanding, Timer, type LucideIcon } from 'lucide-react'
import type { Tab } from '../nav'
import { haptic, tick } from '../lib/haptics'
import { useLiquidGlass } from '../lib/liquidGlass'

const TABS: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
  { id: 'sets', label: 'Sets', Icon: Dumbbell },
  { id: 'sessions', label: 'Sessions', Icon: Timer },
  { id: 'body', label: 'Body', Icon: PersonStanding },
  { id: 'today', label: 'Today', Icon: LayoutList },
]
const PAD = 4 // matches .tabbar padding / .lens inset
const MAX_STRETCH = 0.14 // a fast lens is at most 14% longer
const HYSTERESIS = 0.12 // the finger must pass a tab boundary by 12% of a tab before the highlight moves
// pulling past an end gives a little and stops: never more than 8px out, however far the finger goes
const give = (over: number) => 8 * (1 - Math.exp(-over / 32))

// springs: [stiffness, damping]. Following the finger is tight and calm; landing on a tab overshoots a touch (jelly)
const FOLLOW: [number, number] = [900, 52]
const SETTLE: [number, number] = [420, 26]
const SWELL: [number, number] = [500, 30]

interface Props {
  tab: Tab
  onChange: (t: Tab) => void
}

/**
 * Liquid-glass tab bar (iOS 26 style). Touch anywhere and the lens glides under your finger, follows it as you
 * drag, and settles on the tab you let go over. Motion runs on a small spring simulation that writes the
 * transform straight to the lens each frame, so it never waits on React and never jumps.
 */
export function TabBar({ tab, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  // bar: gentle rim refraction; lens: stronger magnifying bulge that bends the icons beneath it
  useLiquidGlass(ref, { scale: -90, chroma: 6, border: 0.08, mapBlur: 10, blur: 4, saturate: 1.6 })
  useLiquidGlass(lensRef, { scale: -60, chroma: 5, border: 0.14, mapBlur: 6, blur: 0.5, saturate: 1.3, fallbackBlur: 4 })
  const idx = TABS.findIndex((t) => t.id === tab)
  const [pressed, setPressed] = useState(false)
  const [hoverIdx, setHoverIdx] = useState(-1)

  // spring state lives in a ref: x is the lens offset in the bar's own px, p is how swollen it is (0..1)
  const sim = useRef({ x: 0, vx: 0, tx: 0, p: 0, vp: 0, tp: 0, follow: false, raf: 0, last: 0 })
  const drag = useRef<{ over: number } | null>(null)
  const tabRef = useRef(tab)
  tabRef.current = tab
  const reduced = useRef(false)

  const slot = () => {
    const el = ref.current
    return el ? (el.offsetWidth - PAD * 2) / TABS.length : 0
  }
  // the bar is counter-scaled against page zoom, so convert screen px to the bar's own px
  const localX = (clientX: number) => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    return (clientX - r.left) / (r.width / el.offsetWidth || 1)
  }

  const paint = () => {
    const s = sim.current
    const lens = lensRef.current
    if (!lens) return
    const stretch = 1 + Math.min(MAX_STRETCH, Math.abs(s.vx) / 5000)
    const sx = (1 + 0.06 * s.p) * stretch
    const sy = (1 + 0.1 * s.p) / Math.sqrt(stretch) // keeps its volume: longer means a touch thinner
    lens.style.transform = `translate3d(${s.x}px,0,0) scale(${sx},${sy})`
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
      s.vx = 0
      s.p = s.tp
      s.vp = 0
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

  // the lens rests on the current tab: placed instantly on first paint and when the bar resizes, glides otherwise
  useLayoutEffect(() => {
    reduced.current = matchMedia('(prefers-reduced-motion: reduce)').matches
    const s = sim.current
    s.x = s.tx = idx * slot()
    paint()
    const ro = new ResizeObserver(() => {
      if (drag.current) return
      s.x = s.tx = TABS.findIndex((t) => t.id === tabRef.current) * slot()
      s.vx = 0
      paint()
    })
    if (ref.current) ro.observe(ref.current)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(s.raf)
      s.raf = 0
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (drag.current) return
    sim.current.tx = idx * slot()
    sim.current.follow = false
    kick()
  }, [idx]) // eslint-disable-line react-hooks/exhaustive-deps

  // where the finger asks the lens to be (centred under it), with a rubber band past either end
  const fingerTarget = (clientX: number) => {
    const w = slot()
    const end = w * (TABS.length - 1)
    const raw = localX(clientX) - PAD - w / 2
    return raw < 0 ? -give(-raw) : raw > end ? end + give(raw - end) : raw
  }
  const clampIdx = (i: number) => Math.max(0, Math.min(TABS.length - 1, i))

  const down = (e: PointerEvent) => {
    try {
      ref.current?.setPointerCapture(e.pointerId) // keep the drag even when the finger leaves the bar
    } catch {
      // pointer already released (very quick taps on some phones): the tap still resolves on pointerup
    }
    const s = sim.current
    s.tx = fingerTarget(e.clientX)
    s.tp = 1
    s.follow = true
    const over = clampIdx(Math.round(s.tx / slot()))
    drag.current = { over }
    setHoverIdx(over)
    setPressed(true)
    kick()
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const s = sim.current
    s.tx = fingerTarget(e.clientX)
    // the highlight only hops once the finger is clearly over the next tab: no flicker on a boundary
    const f = s.tx / slot()
    if (f > d.over + 0.5 + HYSTERESIS || f < d.over - 0.5 - HYSTERESIS) {
      d.over = clampIdx(Math.round(f))
      setHoverIdx(d.over)
      tick()
    }
    kick()
  }
  const release = (commit: boolean) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const target = commit ? d.over : idx
    const s = sim.current
    s.tx = target * slot()
    s.tp = 0
    s.follow = false
    setPressed(false)
    setHoverIdx(-1)
    kick()
    if (!commit) return
    if (TABS[target].id !== tab) haptic()
    onChange(TABS[target].id)
  }

  return (
    <nav
      ref={ref}
      className="tabbar"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(false)}
      role="tablist"
    >
      <div ref={lensRef} className={`lens ${pressed ? 'pressed' : ''}`} />
      {TABS.map(({ id, label, Icon }, i) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === tab}
          className={`tab ${(hoverIdx === -1 ? id === tab : hoverIdx === i) ? 'on' : ''} ${hoverIdx === i ? 'hover' : ''}`}
          // keyboard activation only (detail === 0); pointer taps are resolved on the bar
          onClick={(e) => e.detail === 0 && onChange(id)}
        >
          <Icon size={27} strokeWidth={id === tab ? 2.3 : 1.9} />
          {label}
        </button>
      ))}
    </nav>
  )
}
