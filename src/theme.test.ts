import { beforeAll, expect, it, vi } from 'vitest'

let theme: typeof import('./theme')
beforeAll(async () => {
  // theme.ts reads the browser when it loads
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true, addEventListener: () => undefined }) })
  vi.stubGlobal('addEventListener', () => undefined)
  vi.stubGlobal('innerWidth', 390)
  vi.stubGlobal('innerHeight', 844)
  theme = await import('./theme')
})

it('every wallpaper has its own id and valid colours', () => {
  expect(new Set(theme.BACKDROPS.map((b) => b.id)).size).toBe(theme.BACKDROPS.length)
  for (const b of theme.BACKDROPS) for (const c of [b.accent, ...b.colors]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
})

it('a removed wallpaper hands over to a current one, plain stays plain', () => {
  for (const id of ['peach', 'midnight', 'lime', 'rose', 'mint']) expect(theme.findBackdrop(id), id).toBeDefined()
  expect(theme.findBackdrop('sunset')?.id).toBe('sunset')
  expect(theme.findBackdrop(undefined)).toBeUndefined()
  expect(theme.findBackdrop('nope')).toBeUndefined()
})
