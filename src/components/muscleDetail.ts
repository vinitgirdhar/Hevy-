import { useEffect, type RefObject } from 'react'
import { MUSCLES } from '../brain/muscles'

/**
 * Anatomical detail over react-muscle-highlighter's flat shapes: fine striations that follow each muscle's
 * real fibre direction, plus soft volume shading (lit from the top left, darker at the edges). Both are
 * colourless overlays, so the recovery / accent colour underneath still shows through.
 *
 * Overlays are copies of the muscle paths inserted right after them, with pointer events off so taps
 * still reach the muscle. The patterns live once in a hidden <svg> on the page.
 */

// fibre angle in degrees for the figure's left side (mirrored on the right); 90 = vertical
const ANGLE: Record<string, number> = {
  chest: -18, // sternum fanning out to the shoulder
  deltoids: 75,
  triceps: 88,
  biceps: 90,
  forearm: 80,
  trapezius: 35,
  'upper-back': 58, // lats sweeping up to the armpit
  'lower-back': 90,
  abs: 90,
  obliques: 55,
  gluteal: 28,
  quadriceps: 84,
  hamstring: 90,
  adductors: 70,
  calves: 88,
}
const MID = 362 // centre line of the library's 724-wide figure

/** The fibre patterns and volume shading, as SVG <defs> markup (also baked into thumbnail images). */
export function detailDefs(): string {
  const angles = new Set(Object.values(ANGLE).flatMap((a) => [a, 180 - a]))
  // organic fibre texture: noise stretched along one axis (long, uneven streaks of shadow and sheen,
  // never ruler-straight), tiled seamlessly and turned to each muscle's fibre direction
  const T = 180
  const fibres = [...angles]
    .map(
      (a) => `<pattern id="mf-${a}" patternUnits="userSpaceOnUse" width="${T}" height="${T}" patternTransform="rotate(${a})">
        <rect width="${T}" height="${T}" filter="url(#mf-noise)"/>
      </pattern>`,
    )
    .join('')
  return `<defs>
    <filter id="mf-noise" filterUnits="userSpaceOnUse" x="0" y="0" width="${T}" height="${T}" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.011 0.19" numOctaves="3" seed="7" stitchTiles="stitch" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.6 0 0 0 -1.05" result="shadow"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 -2.4 0 0.95" result="sheen"/>
      <feComponentTransfer in="sheen" result="sheenSoft"><feFuncA type="linear" slope="0.45"/></feComponentTransfer>
      <feComponentTransfer in="shadow" result="shadowSoft"><feFuncA type="linear" slope="0.62"/></feComponentTransfer>
      <feMerge><feMergeNode in="shadowSoft"/><feMergeNode in="sheenSoft"/></feMerge>
    </filter>
    ${fibres}
    <radialGradient id="mf-vol" cx="0.38" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#fff" stop-opacity="0.26"/>
      <stop offset="0.42" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.78" stop-color="#000" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.38"/>
    </radialGradient></defs>`
}

let defsReady = false
function ensureDefs(): void {
  if (defsReady) return
  defsReady = true
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  svg.innerHTML = detailDefs()
  document.body.appendChild(svg)
}

/** Add fibres and shading to the muscles of one figure; `only` limits it to those muscles (thumbnails). */
export function detail(svg: SVGSVGElement, only?: ReadonlySet<string>): void {
  const key = only ? [...only].sort().join(',') : '*'
  if (svg.dataset.detail === key) return
  svg.querySelectorAll('.mf').forEach((n) => n.remove())
  svg.dataset.detail = key
  for (const p of svg.querySelectorAll<SVGPathElement>('path[id]')) {
    const id = p.id
    if (!(id in MUSCLES) || (only && !only.has(id))) continue
    let left = true
    try {
      const b = p.getBBox()
      left = b.x + b.width / 2 < MID
    } catch {
      // not laid out yet: default to the left-side angle
    }
    const a = ANGLE[id] ?? 90
    const fibre = p.cloneNode() as SVGPathElement
    fibre.removeAttribute('id')
    fibre.setAttribute('class', 'mf')
    fibre.setAttribute('fill', `url(#mf-${left ? a : 180 - a})`)
    fibre.setAttribute('stroke', 'none')
    fibre.style.pointerEvents = 'none'
    const vol = fibre.cloneNode() as SVGPathElement
    vol.setAttribute('fill', 'url(#mf-vol)')
    p.after(fibre, vol)
  }
}

/** Keep every figure inside `ref` detailed; re-runs when `deps` change (colours, gender, side). */
export function useMuscleDetail(ref: RefObject<HTMLElement | null>, deps: unknown[], only?: ReadonlySet<string>): void {
  useEffect(() => {
    ensureDefs()
    const el = ref.current
    if (!el) return
    const run = () => el.querySelectorAll('svg').forEach((s) => detail(s as SVGSVGElement, only))
    // thumbnails (`only`) sit in long lists: detail each one when it scrolls near the screen, not all up front
    if (!only || !('IntersectionObserver' in window)) return run()
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        run()
        io.disconnect()
      },
      { rootMargin: '300px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
