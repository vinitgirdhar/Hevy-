import { useEffect, useRef } from 'react'

/**
 * Live fire behind the finish sheet, in three strengths: 1 = embers glowing along the bottom (Hard),
 * 2 = low flames (All-out), 3 = a full blaze with sparks (Gandfaad).
 *
 * Cheap on phones: a canvas particle system at 1x resolution. Each flame puff is one drawImage of a
 * pre-rendered soft sprite, added with 'lighter' so overlapping puffs burn white-hot at the core and fade
 * to red at the tips. ~120 puffs at full blaze, no filters, no layout, nothing for React to re-render.
 * Strength changes ease in and out (flames grow and die down) instead of popping.
 */

interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  phase: number
  spark: boolean
}

// per strength: puffs per second, rise speed px/s, puff size px, how wide the base is (0..1 of width)
const TIERS = [
  { rate: 0, rise: 0, size: 0, spread: 0, sparks: 0 },
  { rate: 36, rise: 80, size: 62, spread: 0.9, sparks: 0.8 },
  { rate: 60, rise: 130, size: 74, spread: 0.95, sparks: 2.5 },
  { rate: 110, rise: 235, size: 100, spread: 1, sparks: 7 },
]

/** soft round sprite: hot centre fading to nothing, tinted once so drawing is just a copy */
function sprite(inner: string, outer: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.45, outer)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return c
}

export function FireLayer({ heat }: { heat: 0 | 1 | 2 | 3 }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const target = useRef(heat)
  target.current = heat

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // young puffs burn yellow-white, then orange, then dim red as they rise and cool
    const sprites = [
      sprite('rgba(255,244,200,0.9)', 'rgba(255,190,60,0.45)'),
      sprite('rgba(255,170,50,0.75)', 'rgba(255,100,20,0.35)'),
      sprite('rgba(230,70,15,0.55)', 'rgba(150,25,5,0.25)'),
    ]
    const spark = sprite('rgba(255,240,190,1)', 'rgba(255,160,50,0.6)')
    const puffs: Puff[] = []
    let level = 0 // eased strength, 0..3 fractional
    let owed = 0
    let sparksOwed = 0
    let last = performance.now()
    let raf = 0

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      // grow quickly, die down slowly
      const goal = target.current
      level += (goal - level) * Math.min(1, dt * (goal > level ? 3 : 1.6))
      const lo = TIERS[Math.floor(level)]
      const hi = TIERS[Math.min(3, Math.ceil(level))]
      const f = level - Math.floor(level)
      const mix = (k: keyof (typeof TIERS)[number]) => lo[k] + (hi[k] - lo[k]) * f
      const scale = Math.min(1.4, w / 390)

      owed += mix('rate') * dt * scale
      sparksOwed += mix('sparks') * dt
      const spread = mix('spread')
      while (owed >= 1) {
        owed--
        // bunch toward the middle so the blaze peaks in the centre
        const u = (Math.random() + Math.random() + Math.random()) / 3 - 0.5
        puffs.push({
          x: w / 2 + u * w * spread * 1.6,
          y: h + 10,
          vx: (Math.random() - 0.5) * 14,
          vy: -mix('rise') * (0.75 + Math.random() * 0.5) * scale * (1 - Math.abs(u) * 0.9),
          age: 0,
          life: 0.9 + Math.random() * 0.7,
          size: mix('size') * (0.7 + Math.random() * 0.6) * scale,
          phase: Math.random() * 6.28,
          spark: false,
        })
      }
      while (sparksOwed >= 1) {
        sparksOwed--
        puffs.push({
          x: w * (0.15 + Math.random() * 0.7),
          y: h - 20 - Math.random() * h * 0.2,
          vx: (Math.random() - 0.5) * 30,
          vy: -(120 + Math.random() * 120) * scale,
          age: 0,
          life: 1.6 + Math.random() * 1.2,
          size: 3 + Math.random() * 3,
          phase: Math.random() * 6.28,
          spark: true,
        })
      }

      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]
        p.age += dt
        const t = p.age / p.life
        if (t >= 1) {
          puffs.splice(i, 1)
          continue
        }
        // flames sway and lick; sparks drift on a slow wobble
        p.x += (p.vx + Math.sin(p.phase + p.age * (p.spark ? 3 : 7)) * (p.spark ? 22 : 16)) * dt
        p.y += p.vy * dt
        if (p.spark) {
          ctx.globalAlpha = (1 - t) * (t < 0.1 ? t * 10 : 1)
          ctx.drawImage(spark, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2)
          continue
        }
        const s = p.size * (1 - t * 0.65)
        ctx.globalAlpha = Math.min(1, t * 6) * (1 - t)
        ctx.drawImage(sprites[t < 0.3 ? 0 : t < 0.62 ? 1 : 2], p.x - s / 2, p.y - s * 0.6, s, s * 1.2)
      }
      ctx.globalAlpha = 1
      // stop drawing once the fire is out and every puff has faded
      if (goal === 0 && level < 0.02 && !puffs.length) {
        raf = 0
        return
      }
      raf = requestAnimationFrame(frame)
    }
    const start = () => {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    start()
    const wake = setInterval(() => target.current && start(), 250) // relight after it went out
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(wake)
    }
  }, [])

  return <canvas ref={ref} className={`fire-layer heat-${heat}`} aria-hidden />
}
