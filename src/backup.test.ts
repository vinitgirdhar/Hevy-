import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { AppData } from './types'

describe('restoring a backup', () => {
  let store: typeof import('./store')
  beforeAll(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    store = await import('./store')
  })
  const session = { id: 's1', name: 'Push', startedAt: 1, exercises: [] }

  it('a partial backup replaces only what is in it', () => {
    const { useStore, parseBackup } = store
    const { exercises, routines } = useStore.getState()
    useStore.setState({ profile: { ...useStore.getState().profile, name: 'Me' } })
    const own = { id: 'mine', name: 'Sled', equipment: 'other', primary: [], secondary: [], custom: true }
    useStore.getState().importData(parseBackup(JSON.stringify({ exercises: [own], sessions: [session], version: 1 })))
    const s = useStore.getState()
    expect(s.sessions).toEqual([session])
    expect(s.profile.name).toBe('Me')
    expect(s.routines).toEqual(routines)
    expect(s.exercises.length).toBe(exercises.length + 1) // own one added, library kept
  })

  it('refuses files that are not a backup', () => {
    for (const bad of ['date,exercise', '5', 'null', '{}', '{"version":1}', '[]']) expect(() => store.parseBackup(bad)).toThrow('Not a backup file')
    expect(() => store.parseBackup('{"sessions":{}}')).toThrow('This backup is damaged')
    const full = { exercises: [], routines: [], sessions: [], profile: { name: 'x' } } as unknown as AppData
    expect(store.parseBackup(JSON.stringify({ ...full, active: {}, version: 1 }))).toEqual(full)
  })
})
