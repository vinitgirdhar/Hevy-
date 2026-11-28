import { useRef, type HTMLAttributes, type LabelHTMLAttributes } from 'react'
import { useLiquidGlass, type GlassOptions } from '../lib/liquidGlass'

const FLOATING: GlassOptions = { scale: -80, border: 0.1, mapBlur: 10, blur: 6 }

/**
 * Liquid glass surface. Chromium (Chrome, Edge, Android) gets real refraction; Safari / iOS and Firefox,
 * which can't run SVG filters in backdrop-filter, get the `.lg-fallback` frosted glass (see styles.css).
 */
export function GlassDiv({ glass, ...rest }: HTMLAttributes<HTMLDivElement> & { glass?: GlassOptions }) {
  const ref = useRef<HTMLDivElement>(null)
  useLiquidGlass(ref, glass ?? FLOATING)
  return <div ref={ref} {...rest} />
}

/** Same material on a <label> (search bars wrapping an input). */
export function GlassLabel({ glass, ...rest }: LabelHTMLAttributes<HTMLLabelElement> & { glass?: GlassOptions }) {
  const ref = useRef<HTMLLabelElement>(null)
  useLiquidGlass(ref, glass ?? FLOATING)
  return <label ref={ref} {...rest} />
}

/** Same material on a <button> (floating pills). */
export function GlassButton({ glass, ...rest }: HTMLAttributes<HTMLButtonElement> & { glass?: GlassOptions }) {
  const ref = useRef<HTMLButtonElement>(null)
  useLiquidGlass(ref, glass ?? FLOATING)
  return <button ref={ref} {...rest} />
}
