import { useRef, type HTMLAttributes } from 'react'
import { useLiquidGlass, type GlassOptions } from '../lib/liquidGlass'

/** A div with the liquid-glass refraction applied. */
export function GlassDiv({ glass, ...rest }: HTMLAttributes<HTMLDivElement> & { glass?: GlassOptions }) {
  const ref = useRef<HTMLDivElement>(null)
  useLiquidGlass(ref, glass ?? { scale: -80, border: 0.1, mapBlur: 10, blur: 6 })
  return <div ref={ref} {...rest} />
}
