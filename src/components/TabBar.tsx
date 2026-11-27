import { useRef, useState, type PointerEvent } from 'react'
import { Dumbbell, LayoutList, PersonStanding, Timer, type LucideIcon } from 'lucide-react'
import type { Tab } from '../nav'
import { haptic } from '../lib/haptics'
import { useLiquidGlass } from '../lib/liquidGlass'

const TABS: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
  { id: 'sets', label: 'Sets', Icon: Dumbbell },
  { id: 'sessions', label: 'Sessions', Icon: Timer },
  { id: 'body', label: 'Body', Icon: PersonStanding },
  { id: 'today', label: 'Today', Icon: LayoutList },
]
const PAD = 4 // matches .tabbar padding / .lens inset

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
  const start = useRef<{ x: number; moved: boolean } | null>(null)
  const [pressed, setPressed] = useState(false)
  const [dragX, setDragX] = useState<number | null>(null)
  const idx = TABS.findIndex((t) => t.id === tab)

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
    ref.current?.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, moved: false }
    setPressed(true)
  }
  const move = (e: PointerEvent) => {
    if (!start.current) return
    if (Math.abs(e.clientX - start.current.x) > 6) start.current.moved = true
    if (!start.current.moved) return
    const { slot } = geom()
    const x = Math.max(0, Math.min(slot * (TABS.length - 1), localX(e.clientX) - PAD - slot / 2))
    setDragX(x)
  }
  const up = (e: PointerEvent) => {
    if (!start.current) return
    const target = start.current.moved && dragX !== null ? Math.round(dragX / geom().slot) : indexAt(e.clientX)
    start.current = null
    setPressed(false)
    setDragX(null)
    if (TABS[target].id !== tab) haptic()
    onChange(TABS[target].id)
  }
  const cancel = () => {
    start.current = null
    setPressed(false)
    setDragX(null)
  }

  const hoverIdx = dragX !== null ? Math.round(dragX / geom().slot) : -1
  const lensTransform = dragX !== null ? `translateX(${dragX}px)` : `translateX(${idx * 100}%)`

  return (
    <nav ref={ref} className="tabbar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} role="tablist">
      <div
        ref={lensRef}
        className={`lens ${pressed ? 'pressed' : ''} ${dragX !== null ? 'dragging' : ''}`}
        style={{ transform: `${lensTransform} scale(${pressed ? 1.12 : 1}, ${pressed ? 1.18 : 1})` }}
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
