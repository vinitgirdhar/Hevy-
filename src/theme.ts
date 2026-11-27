import type { Accent, Profile } from './types'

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

export function hexRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}

const dark = window.matchMedia('(prefers-color-scheme: dark)')

export function applyTheme({ theme, accent }: Profile): void {
  const resolved = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme
  const a = ACCENTS[accent] ?? ACCENTS.yellow
  const el = document.documentElement
  el.dataset.theme = resolved
  el.style.setProperty('--accent', a.hex)
  el.style.setProperty('--on-accent', a.on)
  el.style.setProperty('--accent-text', resolved === 'light' ? a.lightText : a.hex)
  el.style.setProperty('--accent-soft', `rgba(${hexRgb(a.hex)},${resolved === 'light' ? 0.16 : 0.15})`)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#000000' : '#f2f2f7')
}

export function watchSystemTheme(get: () => Profile): void {
  dark.addEventListener('change', () => applyTheme(get()))
}
