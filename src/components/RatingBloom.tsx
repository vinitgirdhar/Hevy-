import { useEffect, useRef, type RefObject } from 'react'

/**
 * The living bloom behind the workout rating: soft and round when it was easy, more and sharper petals as it
 * gets harder, molten with rising embers at the top. Everything is read from one number (0 = not rated yet,
 * 1–6, fractions while the finger slides), so shape and colour melt from one level into the next.
 * One small canvas, no filters, nothing for React to re-render.
 */

type RGB = [number, number, number]
interface Look {
  petals: number
  /** how deep the petals cut in, 0..1 */
  depth: number
  /** 1 = round petals, higher = pointed */
  sharp: number
  /** turn speed, rad/s */
  spin: number
  hi: RGB
  main: RGB
  deep: RGB
}

const LOOKS: Look[] = [
  { petals: 6, depth: 0.05, sharp: 1, spin: 0.08, hi: [214, 218, 226], main: [150, 156, 168], deep: [98, 104, 118] },
  { petals: 5, depth: 0.12, sharp: 1, spin: 0.1, hi: [196, 244, 255], main: [64, 190, 240], deep: [30, 96, 214] },
  { petals: 6, depth: 0.19, sharp: 1, spin: 0.13, hi: [208, 255, 230], main: [48, 208, 142], deep: [8, 132, 122] },
  { petals: 8, depth: 0.25, sharp: 1.15, spin: 0.17, hi: [255, 246, 190], main: [250, 200, 48], deep: [226, 130, 8] },
  { petals: 10, depth: 0.31, sharp: 1.4, spin: 0.22, hi: [255, 226, 176], main: [255, 146, 50], deep: [222, 72, 20] },
  { petals: 12, depth: 0.37, sharp: 1.8, spin: 0.28, hi: [255, 206, 184], main: [255, 78, 58], deep: [176, 14, 62] },
  { petals: 16, depth: 0.45, sharp: 2.2, spin: 0.36, hi: [255, 244, 204], main: [255, 92, 30], deep: [150, 8, 78] },
]
const LAYERS = 6
const POINTS = 220
const EMBERS = 26
const TAU = Math.PI * 2

const lerp = (a: number, b: number, f: number) => a + (b - a) * f
const mixRGB = (a: RGB, b: RGB, f: number): RGB => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]
const css = (c: RGB, alpha: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`
/** outline of one look at an angle: 1 at a petal's tip, 1 - depth between petals */
const outline = (l: Look, angle: number) => 1 - l.depth + l.depth * Math.pow(0.5 + 0.5 * Math.cos(l.petals * angle), l.sharp)
/** steady pseudo-random 0..1 per ember */
const rnd = (i: number, salt: number) => Math.abs(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453) % 1

export function RatingBloom({ level }: { level: RefObject<number> }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    let shown = level.current ?? 0
    let turn = 0
    let kick = 0 // little swell when it settles into another level
    let step = Math.round(shown)
    let last = performance.now()
    let raf = 0

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      shown += ((level.current ?? 0) - shown) * (still ? 1 : 1 - Math.exp(-dt * 11))
      if (Math.round(shown) !== step) {
        step = Math.round(shown)
        kick = 1
      }
      kick *= Math.exp(-dt * 5)
      const at = Math.max(0, Math.min(6, shown))
      const a = LOOKS[Math.floor(at)]
      const b = LOOKS[Math.ceil(at)]
      const f = at - Math.floor(at)
      const shape = f * f * (3 - 2 * f) // linger on whole levels, where the petals are even
      const hi = mixRGB(a.hi, b.hi, f)
      const main = mixRGB(a.main, b.main, f)
      const deep = mixRGB(a.deep, b.deep, f)
      if (!still) turn += lerp(a.spin, b.spin, f) * dt
      const t = still ? 0 : now / 1000

      const cx = w / 2
      const cy = h / 2
      const breathe = 1 + 0.018 * Math.sin(t * (1.1 + at * 0.35)) + 0.07 * kick
      const R = Math.min(w, h) * (0.35 + at * 0.018) * breathe

      const glow = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, Math.min(w, h) * 0.5)
      glow.addColorStop(0, css(main, 0.2 + at * 0.05))
      // eased fall-off: a straight fade shows its edge as a circle
      glow.addColorStop(0.35, css(main, 0.12 + at * 0.028))
      glow.addColorStop(0.7, css(main, 0.03 + at * 0.006))
      glow.addColorStop(1, css(main, 0))
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h)

      // petals, back to front: deep and see-through outside, bright in the heart
      for (let k = 0; k < LAYERS; k++) {
        const d = k / (LAYERS - 1)
        const r = R * (1 - d * 0.74)
        const rot = turn * (k % 2 ? -1 : 1) * (1 + d * 0.6) + k * 0.31
        ctx.beginPath()
        for (let i = 0; i <= POINTS; i++) {
          const angle = (i / POINTS) * TAU
          // each petal swells and sinks on its own, so it feels alive rather than like a cog
          const sway = 1 + 0.016 * Math.sin(angle * 3 + t * 1.3 + k * 1.7) + 0.003 * at * Math.sin(angle * 5 - t * 2.1 + k)
          const rad = r * lerp(outline(a, angle), outline(b, angle), shape) * sway
          ctx.lineTo(cx + Math.cos(angle + rot) * rad, cy + Math.sin(angle + rot) * rad)
        }
        ctx.closePath()
        const body = d < 0.5 ? mixRGB(deep, main, d * 2) : mixRGB(main, hi, d * 2 - 1)
        const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
        fill.addColorStop(0, css(mixRGB(body, hi, 0.45), 0.92))
        fill.addColorStop(0.65, css(body, 0.72))
        fill.addColorStop(1, css(mixRGB(body, deep, 0.35), 0.42))
        ctx.fillStyle = fill
        ctx.fill()
        ctx.lineWidth = 1
        ctx.strokeStyle = css(hi, 0.2 + d * 0.2)
        ctx.stroke()
      }

      // embers lift off from Hard upwards, thick at the top level
      const heat = still ? 0 : Math.max(0, Math.min(1, (at - 3.6) / 2.4))
      for (let i = 0; heat > 0 && i < EMBERS * heat; i++) {
        const p = (t * (0.16 + rnd(i, 1) * 0.2) + rnd(i, 2)) % 1
        const angle = rnd(i, 3) * TAU
        const x = cx + Math.cos(angle) * R * (0.75 + p * 0.5) + Math.sin(t * 1.6 + i) * 7
        const y = cy + Math.sin(angle) * R * 0.7 - p * h * 0.42
        const size = (1 + rnd(i, 4) * 1.7) * (1 - p * 0.5)
        ctx.fillStyle = css(mixRGB(hi, main, p), Math.sin(p * Math.PI) * 0.9 * heat)
        ctx.beginPath()
        ctx.arc(x, y, size, 0, TAU)
        ctx.fill()
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [level])

  return <canvas ref={ref} className="fs-bloom" aria-hidden />
}
