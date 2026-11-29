import { useEffect, useRef, useState, type PointerEvent } from 'react'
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
const MAX_STRETCH = 0.12 // fast drags lengthen the lens by at most 12%
// pulling past an end gives a little and stops: never more than 8px out, however far the finger goes
const give = (over: number) => 8 * (1 - Math.exp(-over / 32))

interface Props {
  tab: Tab
  onChange: (t: Tab) => void
}

/**
 * Liquid-glass tab bar: tap a tab, or press and drag the lens across tabs and release to switch (iOS 26 style).
 * Pointer handling lives on the bar so a drag that leaves a button still lands correctly.
 */
export function TabBar({ tab, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  // bar: gentle rim refraction; lens: stronger magnifying bulge that bends the icons beneath it
  useLiquidGlass(ref, { scale: -90, chroma: 6, border: 0.08, mapBlur: 10, blur: 4, saturate: 1.6 })
  useLiquidGlass(lensRef, { scale: -60, chroma: 5, border: 0.14, mapBlur: 6, blur: 0.5, saturate: 1.3, fallbackBlur: 4 })
  const start = useRef<{ x: number; moved: boolean; lastX: number; lastT: number; over: number; stretch: number } | null>(null)
  const [pressed, setPressed] = useState(false)
  const [dragX, setDragX] = useState<number | null>(null)
  const [stretch, setStretch] = useState(1)
  const idx = TABS.findIndex((t) => t.id === tab)

  // a tap that switches tabs: the lens stretches as it travels, then settles with a little wobble
  const [travel, setTravel] = useState(false)
  const prevIdx = useRef(idx)
  useEffect(() => {
    if (prevIdx.current === idx) return
    prevIdx.current = idx
    setTravel(true)
    const t = setTimeout(() => setTravel(false), 200)
    return () => clearTimeout(t)
  }, [idx])

  // The bar is counter-scaled against page zoom, so convert screen px to the bar's own px.
  const geom = () => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    const k = r.width / el.offsetWidth || 1
    return { left: r.left, k, slot: (el.offsetWidth - PAD * 2) / TABS.length }
  }
  const localX = (clientX: number) => {
    const { left, k } = geom()
    return (clientX - left) / k
  }
  const indexAt = (clientX: number) => {
    const { slot } = geom()
    return Math.max(0, Math.min(TABS.length - 1, Math.floor((localX(clientX) - PAD) / slot)))
  }

  const down = (e: PointerEvent) => {
    try {
      ref.current?.setPointerCapture(e.pointerId) // keep the drag even when the finger leaves the bar
    } catch {
      // pointer already released (very quick taps on some phones): the tap still resolves on pointerup
    }
    start.current = { x: e.clientX, moved: false, lastX: e.clientX, lastT: e.timeStamp, over: idx, stretch: 1 }
    setPressed(true)
  }
  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s) return
    if (Math.abs(e.clientX - s.x) > 6) s.moved = true
    if (!s.moved) return
    const { slot } = geom()
    const end = slot * (TABS.length - 1)
    const raw = localX(e.clientX) - PAD - slot / 2
    // past either end the lens gives a little and pulls back (rubber band)
    const x = raw < 0 ? -give(-raw) : raw > end ? end + give(raw - end) : raw
    // stretch along the motion with speed, eased so it breathes rather than jitters
    const speed = Math.abs(e.clientX - s.lastX) / Math.max(1, e.timeStamp - s.lastT)
    s.lastX = e.clientX
    s.lastT = e.timeStamp
    s.stretch = s.stretch * 0.7 + (1 + Math.min(MAX_STRETCH, speed * 0.12)) * 0.3
    const over = Math.max(0, Math.min(TABS.length - 1, Math.round(x / slot)))
    if (over !== s.over) {
      s.over = over
      tick() // click as the lens crosses onto another tab
    }
    setStretch(s.stretch)
    setDragX(x)
  }
  const up = (e: PointerEvent) => {
    if (!start.current) return
    const target = start.current.moved ? start.current.over : indexAt(e.clientX)
    start.current = null
    setPressed(false)
    setDragX(null)
    setStretch(1)
    if (TABS[target].id !== tab) haptic()
    onChange(TABS[target].id)
  }
  const cancel = () => {
    start.current = null
    setPressed(false)
    setDragX(null)
    setStretch(1)
  }

  const hoverIdx = dragX !== null ? Math.max(0, Math.min(TABS.length - 1, Math.round(dragX / geom().slot))) : -1
  const lensTransform = dragX !== null ? `translateX(${dragX}px)` : `translateX(${idx * 100}%)`
  // pressed: swells; dragging fast: longer and a touch thinner (keeps its volume); tapping across: brief stretch
  const sx = pressed ? 1.06 * stretch : travel ? 1.1 : 1
  const sy = pressed ? 1.1 / Math.sqrt(stretch) : travel ? 0.95 : 1

  return (
    <nav ref={ref} className="tabbar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} role="tablist">
      <div
        ref={lensRef}
        className={`lens ${pressed ? 'pressed' : ''} ${dragX !== null ? 'dragging' : ''}`}
        style={{ transform: `${lensTransform} scale(${sx}, ${sy})` }}
      />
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
