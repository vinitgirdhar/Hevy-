import { useEffect, useRef, type ReactNode } from 'react'
import { haptic, tick } from './haptics'
import { useLiquidGlass } from './liquidGlass'
import { useSpringLens } from './springLens'

export interface TabItem<T extends string> {
  id: T
  label: string
  /** an icon node, or a function so the icon can change when active (e.g. heavier stroke) */
  icon?: ReactNode | ((active: boolean) => ReactNode)
}

interface Props<T extends string> {
  tabs: Array<TabItem<T>>
  value: T
  onChange: (id: T) => void
  className?: string
}

const PAD = 4 // matches .tabbar padding / .lens inset

/**
 * Liquid-glass tab bar (iOS 26 style): the glass lens glides under your finger on touch, follows it as you drag,
 * and settles on the tab you let go over (motion in useSpringLens).
 */
export function TabBar<T extends string>({ tabs, value, onChange, className = '' }: Props<T>) {
  const ref = useRef<HTMLElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  useLiquidGlass(ref, { saturate: 1.6 })
  useLiquidGlass(lensRef, { saturate: 1.3, fallbackBlur: 4 })
  const idx = Math.max(
    0,
    tabs.findIndex((t) => t.id === value),
  )

  // width cached: reading offsetWidth on every switch forces a layout of the newly shown page mid-animation.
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
    return (width.current - PAD * 2) / tabs.length
  }
  const { pressed, hover, handlers } = useSpringLens({
    count: tabs.length,
    index: idx,
    slot,
    observe: ref,
    // the bar may be counter-scaled (--ui-s), so convert screen px to the bar's own px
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
      if (tabs[i].id !== value) haptic()
      onChange(tabs[i].id)
    },
  })

  return (
    <nav ref={ref} className={`tabbar ${className}`} style={{ ['--n' as string]: tabs.length }} {...handlers} role="tablist">
      <div ref={lensRef} className={`lens ${pressed ? 'pressed' : ''}`} />
      {tabs.map(({ id, label, icon }, i) => {
        const active = id === value
        return (
          <button
            key={id}
            role="tab"
            aria-selected={active}
            className={`tab ${(hover === -1 ? active : hover === i) ? 'on' : ''} ${hover === i ? 'hover' : ''}`}
            // keyboard activation only (detail === 0); pointer taps are resolved on the bar
            onClick={(e) => e.detail === 0 && onChange(id)}
          >
            {typeof icon === 'function' ? icon(active) : icon}
            {label}
          </button>
        )
      })}
    </nav>
  )
}
