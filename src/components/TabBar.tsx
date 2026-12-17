import { useEffect, useRef } from 'react'
import { Dumbbell, LayoutList, PersonStanding, Timer, type LucideIcon } from 'lucide-react'
import type { Tab } from '../nav'
import { haptic, tick } from '../lib/haptics'
import { useLiquidGlass } from '../lib/liquidGlass'
import { useSpringLens } from '../lib/springLens'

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
 * Liquid-glass tab bar (iOS 26 style): the glass lens glides under your finger on touch, follows it as you drag,
 * and settles on the tab you let go over (motion in useSpringLens).
 */
export function TabBar({ tab, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  // bar: gentle rim refraction; lens: stronger magnifying bulge that bends the icons beneath it
  useLiquidGlass(ref, { scale: -90, chroma: 6, border: 0.08, mapBlur: 10, blur: 4, saturate: 1.6 })
  useLiquidGlass(lensRef, { scale: -60, chroma: 5, border: 0.14, mapBlur: 6, blur: 0.5, saturate: 1.3, fallbackBlur: 4 })
  const idx = TABS.findIndex((t) => t.id === tab)

  // width cached: reading offsetWidth on every switch forced a full layout of the newly shown tab mid-animation.
  // The bar only changes size with the window, and resize fires before the lens's ResizeObserver re-reads it.
  const width = useRef(0)
  useEffect(() => {
    const reset = () => (width.current = 0)
    addEventListener('resize', reset)
    return () => removeEventListener('resize', reset)
  }, [])
  const slot = () => {
    const el = ref.current
    if (!el) return 0
    width.current ||= el.offsetWidth
    return (width.current - PAD * 2) / TABS.length
  }
  const { pressed, hover, handlers } = useSpringLens({
    count: TABS.length,
    index: idx,
    slot,
    observe: ref,
    // the bar is counter-scaled against page zoom, so convert screen px to the bar's own px
    at: (clientX) => {
      const el = ref.current!
      const r = el.getBoundingClientRect()
      return ((clientX - r.left) / (r.width / el.offsetWidth || 1) - PAD) / slot() - 0.5
    },
    paint: ({ x, stretch, press }) => {
      const lens = lensRef.current
      if (!lens) return
      const sx = (1 + 0.06 * press) * stretch
      const sy = (1 + 0.1 * press) / Math.sqrt(stretch) // keeps its volume: longer means a touch thinner
      lens.style.transform = `translate3d(${x}px,0,0) scale(${sx},${sy})`
    },
    onCross: tick,
    onCommit: (i) => {
      if (TABS[i].id !== tab) haptic()
      onChange(TABS[i].id)
    },
  })

  return (
    <nav ref={ref} className="tabbar" {...handlers} role="tablist">
      <div ref={lensRef} className={`lens ${pressed ? 'pressed' : ''}`} />
      {TABS.map(({ id, label, Icon }, i) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === tab}
          className={`tab ${(hover === -1 ? id === tab : hover === i) ? 'on' : ''} ${hover === i ? 'hover' : ''}`}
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
