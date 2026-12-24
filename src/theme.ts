import { flushSync } from 'react-dom'
import type { Accent, Profile, Theme } from './types'

interface AccentDef {
  label: string
  hex: string
  /** text/icon colour drawn on top of the accent fill */
  on: string
  /** darker variant for accent-coloured text on light backgrounds */
  lightText: string
}

export const ACCENTS: Record<Accent, AccentDef> = {
  yellow: { label: 'Neon Yellow', hex: '#E4FF3A', on: '#0b0b0b', lightText: '#6d7a00' },
  red: { label: 'Racing Red', hex: '#FF3B47', on: '#ffffff', lightText: '#d61f2c' },
  orange: { label: 'Blaze Orange', hex: '#FF7A1A', on: '#0b0b0b', lightText: '#c95500' },
  pink: { label: 'Hot Pink', hex: '#FF3D9A', on: '#ffffff', lightText: '#d4157a' },
  violet: { label: 'Ultra Violet', hex: '#9B7BFF', on: '#ffffff', lightText: '#6a45f5' },
  blue: { label: 'Electric Blue', hex: '#3D8BFF', on: '#ffffff', lightText: '#1a6dff' },
  cyan: { label: 'Ice Cyan', hex: '#22D3EE', on: '#0b0b0b', lightText: '#0a8aa3' },
}

/** iOS-Settings-style tile colours used for icons across the app. */
export const TILE = {
  red: '#FF3B47',
  orange: '#FF7A1A',
  yellow: '#FFC400',
  green: '#30D158',
  mint: '#00C7BE',
  cyan: '#22B8EE',
  blue: '#3D8BFF',
  indigo: '#5E5CE6',
  violet: '#9B7BFF',
  pink: '#FF3D9A',
  gray: '#8E8E93',
} as const

/** Gradient wallpapers: three colours blended as soft glows over the theme's background. */
/** Each wallpaper brings its own accent, so buttons, rings and highlights match it (the hue bar hides while one is on). */
export const BACKDROPS: Array<{ id: string; label: string; mood: string; accent: string; colors: [string, string, string] }> = [
  { id: 'gunmetal', label: 'Gunmetal', mood: 'Cold steel', accent: '#9fb3c8', colors: ['#7c8ea3', '#3b4757', '#5b6b7e'] },
  { id: 'redline', label: 'Redline', mood: 'Carbon and red', accent: '#ff3b30', colors: ['#3c3c42', '#d01212', '#1b1b1f'] },
  { id: 'blackgold', label: 'Black Gold', mood: 'Champion metal', accent: '#e6b03c', colors: ['#c58a1b', '#2a2418', '#8a5a12'] },
  { id: 'commando', label: 'Commando', mood: 'Army green', accent: '#a9bd5f', colors: ['#6f8238', '#3a4028', '#4f6130'] },
  { id: 'stealth', label: 'Stealth', mood: 'Deep navy', accent: '#4f8cff', colors: ['#1a45a6', '#2a3546', '#0f2a66'] },
  { id: 'sunset', label: 'Sunset', mood: 'Warm and golden', accent: '#ff7a1a', colors: ['#ff7a1a', '#ff3d9a', '#7c3aed'] },
  { id: 'aurora', label: 'Aurora', mood: 'Northern lights', accent: '#30d158', colors: ['#22d3ee', '#30d158', '#3d8bff'] },
  { id: 'ocean', label: 'Ocean', mood: 'Deep and calm', accent: '#22b8ee', colors: ['#0ea5e9', '#3d5afe', '#06b6d4'] },
  { id: 'ember', label: 'Ember', mood: 'Fire in the belly', accent: '#ff9500', colors: ['#ff3b30', '#ff9500', '#b91c1c'] },
  { id: 'lavender', label: 'Lavender', mood: 'Soft and dreamy', accent: '#b49bff', colors: ['#a78bfa', '#f0abfc', '#6366f1'] },
]

/** Removed wallpapers still saved in someone's profile or backup, and the one that takes over. */
const RETIRED: Record<string, string> = { peach: 'blackgold', midnight: 'stealth', lime: 'commando', rose: 'redline', mint: 'aurora' }

/** The wallpaper for a saved profile id; undefined = plain. */
export const findBackdrop = (id?: string) => BACKDROPS.find((b) => b.id === (RETIRED[id ?? ''] ?? id))

/** Small preview of a wallpaper, for the picker. */
export const backdropPreview = (c: [string, string, string]): string =>
  `radial-gradient(90% 80% at 15% 10%, ${c[0]}, transparent 70%), radial-gradient(90% 80% at 90% 40%, ${c[1]}, transparent 70%), radial-gradient(110% 90% at 40% 100%, ${c[2]}, transparent 75%), #111`

export function hexRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}

const dark = window.matchMedia('(prefers-color-scheme: dark)')

/** Accent actually in use: the custom hue-bar colour, else the preset. */
export function resolveAccent(p: Pick<Profile, 'accent' | 'accentHex'>): { hex: string; on: string; lightText: string } {
  if (p.accentHex && /^#[0-9a-f]{6}$/i.test(p.accentHex)) {
    const [r, g, b] = hexRgb(p.accentHex).split(',').map(Number)
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    const dark = (v: number) =>
      Math.round(v * 0.62)
        .toString(16)
        .padStart(2, '0')
    return { hex: p.accentHex, on: lum > 0.6 ? '#0b0b0b' : '#ffffff', lightText: `#${dark(r)}${dark(g)}${dark(b)}` }
  }
  return ACCENTS[p.accent] ?? ACCENTS.yellow
}

/** Vivid colour for a hue (0–359): full saturation, bright enough to glow on black. */
export function hueToHex(h: number): string {
  const s = 1
  const l = 0.58
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

export function hexToHue(hex: string): number {
  const [r, g, b] = hexRgb(hex)
    .split(',')
    .map((v) => Number(v) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (!d) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

/** Matte finish: same hue as a soft pastel (lighter, gently saturated), so it reads calm, not neon or muddy. */
export function matteAccent(hex: string): { hex: string; on: string; lightText: string } {
  const [r, g, b] = hexRgb(hex)
    .split(',')
    .map((v) => Number(v) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  const l0 = (max + min) / 2
  const s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0
  const s = s0 * 0.72
  const l = 0.78
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const m = l - c / 2
  const out = [r1, g1, b1].map((v) => Math.round((v + m) * 255))
  const toHex = (vs: number[]) => '#' + vs.map((v) => v.toString(16).padStart(2, '0')).join('')
  const lum = (0.299 * out[0] + 0.587 * out[1] + 0.114 * out[2]) / 255
  return { hex: toHex(out), on: lum > 0.55 ? '#0b0b0b' : '#ffffff', lightText: toHex(out.map((v) => Math.round(v * 0.6))) }
}

export function applyTheme(p: Profile): void {
  // a profile saved without a theme (old or damaged data) would leave every colour token unset
  const theme = p.theme === 'light' || p.theme === 'system' ? p.theme : 'dark'
  const resolved = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme
  const bd = findBackdrop(p.backdrop)
  const vivid = resolveAccent(bd ? { accent: p.accent, accentHex: bd.accent } : p)
  const a = p.finish === 'matte' ? matteAccent(vivid.hex) : vivid
  const el = document.documentElement
  el.dataset.theme = resolved
  el.dataset.finish = p.finish ?? 'vivid'
  el.style.setProperty('--accent', a.hex)
  el.style.setProperty('--on-accent', a.on)
  el.style.setProperty('--accent-text', resolved === 'light' ? a.lightText : a.hex)
  el.style.setProperty('--accent-soft', `rgba(${hexRgb(a.hex)},${resolved === 'light' ? 0.16 : 0.15})`)
  if (bd) {
    el.dataset.backdrop = bd.id
    bd.colors.forEach((c, i) => el.style.setProperty(`--g${i + 1}`, c))
  } else delete el.dataset.backdrop
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#000000' : '#f2f2f7')
}

export function watchSystemTheme(get: () => Profile): void {
  dark.addEventListener('change', () => applyTheme(get()))
}

// where the last tap landed, so a theme change can grow out of the button that made it
let tapX = innerWidth / 2
let tapY = innerHeight / 2
addEventListener('pointerdown', (e) => ((tapX = e.clientX), (tapY = e.clientY)), { capture: true, passive: true })

const resolve = (t: Theme) => (t === 'system' ? (dark.matches ? 'dark' : 'light') : t)

/**
 * Apply a look change (theme, finish) with a circular reveal from the tapped button
 * (View Transitions: iOS 18+, Chrome 111+). Older browsers and Reduce Motion switch instantly.
 */
export function reveal(apply: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const x = tapX
  const y = tapY
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  doc
    .startViewTransition(() => flushSync(apply))
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => undefined)
}

export function changeTheme(theme: Theme, apply: (t: Theme) => void): void {
  if (resolve(theme) === document.documentElement.dataset.theme) return apply(theme)
  reveal(() => apply(theme))
}
