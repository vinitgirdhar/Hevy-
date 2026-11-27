/*!
 * Liquid glass refraction — ported to TypeScript from deepika-builds/liquid-glass (MIT, © 2026 Deepika Rao).
 * https://github.com/deepika-builds/liquid-glass
 * Technique per https://aave.com/design/building-glass-for-the-web and https://github.com/rizroze/liquid-glass
 *
 * Real refraction (edge bulge + prism fringe) where backdrop-filter accepts SVG filters (Chromium:
 * Chrome, Edge, Android). Safari / iOS and Firefox get the library's frosted-blur fallback.
 */
import { useEffect, type RefObject } from 'react'

export interface GlassOptions {
  /** displacement strength; negative = magnifying bulge (−60 subtle … −180 dramatic) */
  scale?: number
  /** per-channel scale stagger (prism fringe); 0 disables */
  chroma?: number
  /** neutral interior inset, fraction of the smaller side */
  border?: number
  /** curvature of the bulge: small = hard rim, large = dome */
  mapBlur?: number
  blur?: number
  saturate?: number
  radius?: number | null
  fallbackBlur?: number
}

export interface GlassHandle {
  supported: boolean
  refresh: () => void
  destroy: () => void
}

const SVG_NS = 'http://www.w3.org/2000/svg'
let uid = 0
let svgDefs: SVGDefsElement | null = null

export const glassSupported: boolean = (() => {
  const ua = navigator.userAgent
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)
  const isFirefox = /Firefox/.test(ua)
  if (isSafari || isFirefox) return false
  if (!CSS.supports('backdrop-filter', 'url(#lg)')) return false
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 4
    c.getContext('2d')!.getImageData(0, 0, 1, 1)
    return true
  } catch {
    return false
  }
})()

function ensureDefs(): SVGDefsElement {
  if (svgDefs) return svgDefs
  const svg = document.createElementNS(SVG_NS, 'svg')
  // width/height 0 keeps it renderable (display:none would break feImage)
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  svgDefs = document.createElementNS(SVG_NS, 'defs')
  svg.appendChild(svgDefs)
  document.body.appendChild(svg)
  return svgDefs
}

// Displacement map, gradient-difference method: red left→right ramp = X, blue top→bottom ramp = Y.
// A blurred, inset 50%-gray rounded rect neutralizes the interior, confining refraction to the rim.
function makeMap(w: number, h: number, radius: number, border: number, mapBlur: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  const gx = ctx.createLinearGradient(0, 0, w, 0)
  gx.addColorStop(0, 'rgb(0,0,0)')
  gx.addColorStop(1, 'rgb(255,0,0)')
  ctx.fillStyle = gx
  ctx.fillRect(0, 0, w, h)

  const gy = ctx.createLinearGradient(0, 0, 0, h)
  gy.addColorStop(0, 'rgb(0,0,0)')
  gy.addColorStop(1, 'rgb(0,0,255)')
  ctx.globalCompositeOperation = 'difference'
  ctx.fillStyle = gy
  ctx.fillRect(0, 0, w, h)

  ctx.globalCompositeOperation = 'source-over'
  const inset = border * Math.min(w, h)
  ctx.filter = `blur(${mapBlur}px)`
  ctx.fillStyle = 'rgba(128,128,128,0.93)'
  ctx.beginPath()
  ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, Math.max(radius - inset, 2))
  ctx.fill()
  ctx.filter = 'none'
  return canvas.toDataURL()
}

// Three displacement passes at staggered scales, channels isolated and screen-blended: the prism fringe.
function buildFilter(id: string, scales: number[]): { filter: SVGFilterElement; feImage: SVGFEImageElement } {
  const filter = document.createElementNS(SVG_NS, 'filter')
  filter.setAttribute('id', id)
  filter.setAttribute('x', '0')
  filter.setAttribute('y', '0')
  filter.setAttribute('width', '100%')
  filter.setAttribute('height', '100%')
  // load-bearing: linearRGB would turn neutral gray into a phantom displacement
  filter.setAttribute('color-interpolation-filters', 'sRGB')

  const feImage = document.createElementNS(SVG_NS, 'feImage')
  feImage.setAttribute('x', '0')
  feImage.setAttribute('y', '0')
  feImage.setAttribute('result', 'map')
  feImage.setAttribute('preserveAspectRatio', 'none')
  filter.appendChild(feImage)

  const keep = ['1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']
  for (let i = 0; i < 3; i++) {
    const disp = document.createElementNS(SVG_NS, 'feDisplacementMap')
    disp.setAttribute('in', 'SourceGraphic')
    disp.setAttribute('in2', 'map')
    disp.setAttribute('scale', String(scales[i]))
    disp.setAttribute('xChannelSelector', 'R')
    disp.setAttribute('yChannelSelector', 'B')
    disp.setAttribute('result', `d${i}`)
    filter.appendChild(disp)
    const cm = document.createElementNS(SVG_NS, 'feColorMatrix')
    cm.setAttribute('in', `d${i}`)
    cm.setAttribute('type', 'matrix')
    cm.setAttribute('values', keep[i])
    cm.setAttribute('result', `c${i}`)
    filter.appendChild(cm)
  }
  const b1 = document.createElementNS(SVG_NS, 'feBlend')
  b1.setAttribute('in', 'c0')
  b1.setAttribute('in2', 'c1')
  b1.setAttribute('mode', 'screen')
  b1.setAttribute('result', 'c01')
  filter.appendChild(b1)
  const b2 = document.createElementNS(SVG_NS, 'feBlend')
  b2.setAttribute('in', 'c01')
  b2.setAttribute('in2', 'c2')
  b2.setAttribute('mode', 'screen')
  filter.appendChild(b2)

  ensureDefs().appendChild(filter)
  return { filter, feImage }
}

function resolveRadius(el: HTMLElement, w: number, h: number, override: number | null): number {
  if (override != null) return override
  const raw = getComputedStyle(el).borderTopLeftRadius || '0px'
  const v = parseFloat(raw) || 0
  // pill shapes (999px) clamp to half the short side
  return Math.min(raw.trim().endsWith('%') ? (v / 100) * Math.min(w, h) : v, Math.min(w, h) / 2)
}

export function liquidGlass(el: HTMLElement, opts: GlassOptions = {}): GlassHandle {
  const o = { scale: -112, chroma: 6, border: 0.07, mapBlur: 12, blur: 3, saturate: 1.5, radius: null, fallbackBlur: 16, ...opts }

  if (!glassSupported) {
    const frosted = `blur(${o.fallbackBlur}px) saturate(${o.saturate})`
    el.style.backdropFilter = frosted
    el.style.setProperty('-webkit-backdrop-filter', frosted)
    el.classList.add('lg-fallback')
    return {
      supported: false,
      refresh: () => undefined,
      destroy: () => {
        el.style.backdropFilter = ''
        el.style.removeProperty('-webkit-backdrop-filter')
        el.classList.remove('lg-fallback')
      },
    }
  }

  const id = `lg-filter-${++uid}`
  const parts = buildFilter(id, [o.scale, o.scale + o.chroma, o.scale + 2 * o.chroma])

  const refresh = () => {
    const w = el.offsetWidth
    const h = el.offsetHeight
    if (!w || !h) return
    parts.feImage.setAttribute('href', makeMap(w, h, resolveRadius(el, w, h, o.radius), o.border, o.mapBlur))
    parts.feImage.setAttribute('width', String(w))
    parts.feImage.setAttribute('height', String(h))
  }
  refresh()
  el.style.backdropFilter = `url(#${id}) blur(${o.blur}px) saturate(${o.saturate})`
  el.classList.add('lg-on')

  let timer: ReturnType<typeof setTimeout> | undefined
  const ro = new ResizeObserver(() => {
    clearTimeout(timer)
    timer = setTimeout(refresh, 120)
  })
  ro.observe(el)

  return {
    supported: true,
    refresh,
    destroy: () => {
      ro.disconnect()
      clearTimeout(timer)
      parts.filter.remove()
      el.style.backdropFilter = ''
      el.classList.remove('lg-on')
    },
  }
}

/** React binding: apply on mount, remove on unmount. */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, opts?: GlassOptions): void {
  useEffect(() => {
    if (!ref.current) return
    const g = liquidGlass(ref.current, opts)
    return () => g.destroy()
    // options are static per call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref])
}
