import { useEffect, useRef } from 'react'
import { reducedMotion } from '../lib/motion'

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  spin: number
  vs: number
  flip: number
  vf: number
  color: string
  age: number
  life: number
}
interface Burst {
  /** where it bursts from, 0..1 of the screen (default: centre, a third down) */
  x?: number
  y?: number
  count?: number
  /** launch speed, px per second */
  power?: number
}

let fire: ((b: Burst) => void) | undefined
/** Throw confetti in the app's accent colour with gold and white. Does nothing with Reduce Motion on. */
export const celebrate = (b: Burst = {}): void => fire?.(b)

const GRAVITY = 1150

/** One canvas for the whole app; it only draws while something is in the air. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let bits: Bit[] = []
    let raf = 0
    let last = 0

    const frame = (t: number) => {
      const dt = Math.min(0.034, (t - last) / 1000 || 0.016)
      last = t
      const { width, height } = canvas
      const scale = width / canvas.clientWidth
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, width, height)
      bits = bits.filter((b) => b.age < b.life && b.y < canvas.clientHeight + 20)
      for (const b of bits) {
        b.age += dt
        const drag = Math.exp(-2.1 * dt)
        b.vx *= drag
        b.vy = b.vy * drag + GRAVITY * dt * 0.55
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.spin += b.vs * dt
        b.flip += b.vf * dt
        const tumble = Math.cos(b.flip)
        ctx.setTransform(scale, 0, 0, scale, b.x * scale, b.y * scale)
        ctx.rotate(b.spin)
        ctx.scale(1, tumble)
        ctx.globalAlpha = Math.min(1, (b.life - b.age) * 2.5)
        ctx.fillStyle = b.color
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
      }
      ctx.globalAlpha = 1
      raf = bits.length ? requestAnimationFrame(frame) : 0
    }

    fire = ({ x = 0.5, y = 0.34, count = 90, power = 900 }) => {
      if (reducedMotion()) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr)
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr)
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e4ff3a'
      const colors = [accent, accent, '#ffd76a', '#ffffff', '#ff8a5c']
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5
        const v = power * (0.35 + Math.random() * 0.8)
        const size = 5 + Math.random() * 5
        bits.push({
          x: x * w,
          y: y * h,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          w: size,
          h: size * (Math.random() < 0.4 ? 0.45 : 1.3),
          spin: Math.random() * 6,
          vs: (Math.random() - 0.5) * 9,
          flip: Math.random() * 6,
          vf: 5 + Math.random() * 9,
          color: colors[i % colors.length],
          age: 0,
          life: 1.7 + Math.random() * 1.3,
        })
      }
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    return () => {
      cancelAnimationFrame(raf)
      fire = undefined
    }
  }, [])
  return <canvas ref={ref} className="confetti" aria-hidden />
}
