// Rasterizes the app icon ("Porcelain": three rising bars on a light tile) to PNG with zero deps.
// Same drawing as LogoMark in src/components/Boot.tsx and the #splash SVG in index.html.
// Run: npm run icons
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const clamp = (x) => Math.min(1, Math.max(0, x))

// geometry in a 100×100 box (matches the SVG viewBox). Two looks: light (Home Screen) and dark (launch, dark mode).
const GEOM = [
  { x: 16, y: 56, w: 16, h: 24 },
  { x: 42, y: 40, w: 16, h: 40 },
  { x: 68, y: 20, w: 16, h: 60 },
]
const ORANGE = [hex('#ff9a4d'), hex('#ff5a0f')]
export const LOOKS = {
  light: { bg: [hex('#ffffff'), hex('#d9dae1')], sheen: 0.55, bars: [[hex('#dcdee5'), hex('#bcbec8')], [hex('#a3a4ae'), hex('#7c7d88')], ORANGE], shadow: 0.2, glow: 0.28 },
  dark: { bg: [hex('#3a3b42'), hex('#0d0d10')], sheen: 0.16, bars: [[hex('#5d5e68'), hex('#41424a')], [hex('#9a9ba6'), hex('#6d6e79')], ORANGE], shadow: 0.45, glow: 0.45 },
}
const BAR_R = 5

/** signed distance to a rounded rectangle (negative inside) */
function sdRect(px, py, { x, y, w, h }, r) {
  const qx = Math.abs(px - (x + w / 2)) - (w / 2 - r)
  const qy = Math.abs(py - (y + h / 2)) - (h / 2 - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

const WHITE = [255, 255, 255]

/** colour of the icon at (u, v) in 0..100, `px` = icon pixels per unit (for anti-aliasing) */
function iconColor(u, v, px, look) {
  let c = mix(look.bg[0], look.bg[1], clamp((u * 0.35 + v) / 135))
  c = mix(c, WHITE, look.sheen * (1 - clamp(v / 48)) * (1 - clamp(u / 160))) // light from the top-left
  GEOM.forEach((b, i) => {
    // soft contact shadow under every bar; the orange one also casts a warm glow
    const s = sdRect(u, v - 2.5, b, BAR_R)
    const a = look.shadow * (1 - clamp((s + 1) / 4))
    if (a > 0) c = mix(c, [0, 0, 0], a)
    if (i === 2) {
      const g = look.glow * (1 - clamp((sdRect(u, v - 3, b, BAR_R) + 1) / 9)) ** 2
      if (g > 0) c = mix(c, ORANGE[1], g)
    }
  })
  GEOM.forEach((b, i) => {
    const a = clamp(0.5 - sdRect(u, v, b, BAR_R) * px)
    if (!a) return
    const [top, bottom] = look.bars[i]
    let bc = mix(top, bottom, clamp((v - b.y) / b.h))
    bc = mix(bc, WHITE, 0.22 * (1 - clamp((u - b.x) / b.w)) ** 2) // glossy left edge
    bc = mix(bc, WHITE, 0.35 * (1 - clamp((v - b.y) / 3))) // bright top lip
    c = mix(c, bc, a)
  })
  return c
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

function encode(w, h, raw, colorType = 2) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = colorType
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/** full-bleed square: iOS and Android mask the corners themselves */
function icon(size, look) {
  const row = size * 3 + 1
  const raw = Buffer.alloc(size * row)
  const px = size / 100
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const c = iconColor(((x + 0.5) / size) * 100, ((y + 0.5) / size) * 100, px, look)
      const o = y * row + 1 + x * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(c[i])
    }
  return encode(size, size, raw)
}

mkdirSync('public/icons', { recursive: true })
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  writeFileSync(`public/icons/${name}.png`, icon(size, LOOKS.light))
}
writeFileSync('public/icons/icon-dark-192.png', icon(192, LOOKS.dark))
writeFileSync('public/icons/icon-dark-512.png', icon(512, LOOKS.dark))

// Android 13+ themed icons: one-colour silhouette on transparent, the system tints it
function monochrome(size) {
  const row = size * 4 + 1
  const raw = Buffer.alloc(size * row)
  const px = size / 100
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // keep the bars inside the inner 66% safe zone the system crops to
      const u = 50 + (((x + 0.5) / size) * 100 - 50) / 0.62
      const v = 50 + (((y + 0.5) / size) * 100 - 50) / 0.62
      let a = 0
      for (const b of GEOM) a = Math.max(a, clamp(0.5 - sdRect(u, v, b, BAR_R) * px * 0.62))
      const o = y * row + 1 + x * 4
      raw[o] = raw[o + 1] = raw[o + 2] = 255
      raw[o + 3] = Math.round(a * 255)
    }
  return encode(size, size, raw, 6)
}
writeFileSync('public/icons/icon-monochrome.png', monochrome(512))
console.log('icons written to public/icons')

// ---------- iOS launch images ----------
// iOS shows these while a Home Screen app cold-starts (otherwise: a blank black screen). Same picture as
// the #splash in index.html — black, the dark icon tile centred at 128 pt — so launch → splash → app is seamless.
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
  const px = logo / 100
  const tile = { x: 0, y: 0, w: 100, h: 100 }
  for (let y = y0; y < y0 + logo; y++)
    for (let x = x0; x < x0 + logo; x++) {
      const u = ((x - x0 + 0.5) / logo) * 100
      const v = ((y - y0 + 0.5) / logo) * 100
      const a = clamp(0.5 - sdRect(u, v, tile, 22.5) * px) // rounded tile on black
      if (!a) continue
      const c = iconColor(u, v, px, LOOKS.dark)
      const o = y * row + 1 + x * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(c[i] * a)
    }
  return encode(w, h, raw)
}

mkdirSync('public/splash', { recursive: true })
for (const [cw, ch, dpr] of SPLASH_SCREENS) writeFileSync(`public/splash/${cw}x${ch}@${dpr}.png`, splash(cw * dpr, ch * dpr, 128 * dpr))
console.log('launch images written to public/splash')
