/**
 * Glass material for floating bars, pills and switch thumbs: frosted blur + saturation (styled by
 * .lg-fallback in styles.css). Every browser gets this same version.
 *
 * ponytail: the SVG refraction (feDisplacementMap inside backdrop-filter, Chromium only) was removed: it
 * re-ran three displacement passes on every scrolled frame under the tab bar and made Android jitter.
 * Smoothness beats the edge bulge.
 */
import { useEffect, type RefObject } from 'react'

export interface GlassOptions {
  saturate?: number
  fallbackBlur?: number
  // legacy refraction knobs, ignored
  scale?: number
  chroma?: number
  border?: number
  mapBlur?: number
  blur?: number
}

export function liquidGlass(el: HTMLElement, opts: GlassOptions = {}): () => void {
  const frosted = `blur(${opts.fallbackBlur ?? 16}px) saturate(${opts.saturate ?? 1.5})`
  el.style.backdropFilter = frosted
  el.style.setProperty('-webkit-backdrop-filter', frosted)
  el.classList.add('lg-fallback')
  return () => {
    el.style.backdropFilter = ''
    el.style.removeProperty('-webkit-backdrop-filter')
    el.classList.remove('lg-fallback')
  }
}

/** React binding: apply on mount, remove on unmount. */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, opts?: GlassOptions): void {
  useEffect(() => {
    if (!ref.current) return
    return liquidGlass(ref.current, opts)
    // options are static per call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref])
}
