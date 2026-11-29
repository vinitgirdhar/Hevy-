// Rasterizes the HEVY line mark to PNG with zero deps.
// Run: npm run icons
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const ACCENT = [228, 255, 58] // neon yellow
const BG = [0, 0, 0]

// HEVY mark: one line, flat then a sharp upward edge (matches LogoMark SVG "M20 67 H52 L80 33")
const SEGMENTS = [
  [0.2, 0.67, 0.52, 0.67, 0.04],
  [0.52, 0.67, 0.8, 0.33, 0.04],
]

function distToSeg(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1
  const dy = y2 - y1
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function crc32(buf) {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size
      const v = (y + 0.5) / size
      let a = 0
      for (const s of SEGMENTS) {
        const d = distToSeg(u, v, s) - s[4]
        a = Math.max(a, Math.min(1, Math.max(0, 0.5 - d * size)))
      }
      const o = y * (size * 3 + 1) + 1 + x * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BG[i] + (ACCENT[i] - BG[i]) * a)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  writeFileSync(`public/icons/${name}.png`, png(size))
}
console.log('icons written to public/icons')

// ---------- iOS launch images ----------
// iOS shows these while a Home Screen app cold-starts (otherwise: a blank black screen). Same picture as
// the #splash in index.html — black, logo centred at 128 pt — so launch → splash → app is seamless.
// [CSS width, CSS height, pixel ratio] per iPhone screen.
export const SPLASH_SCREENS = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [360, 780, 3], [320, 568, 2],
]

function splash(w, h, logo) {
  const row = w * 3 + 1
  const raw = Buffer.alloc(h * row) // zero = black, filter byte 0
  const x0 = Math.round((w - logo) / 2)
  const y0 = Math.round((h - logo) / 2)
  const r = 0.035 // stroke half-width as a fraction of the mark box (svg stroke-width 7 of 100)
  for (let y = y0; y < y0 + logo; y++)
    for (let x = x0; x < x0 + logo; x++) {
      const u = (x - x0 + 0.5) / logo
      const v = (y - y0 + 0.5) / logo
      let a = 0
      for (const s of SEGMENTS) a = Math.max(a, Math.min(1, Math.max(0, 0.5 - (distToSeg(u, v, s) - r) * logo)))
      if (!a) continue
      const o = y * row + 1 + x * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(ACCENT[i] * a)
    }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

mkdirSync('public/splash', { recursive: true })
for (const [cw, ch, dpr] of SPLASH_SCREENS) writeFileSync(`public/splash/${cw}x${ch}@${dpr}.png`, splash(cw * dpr, ch * dpr, 128 * dpr))
console.log('launch images written to public/splash')
