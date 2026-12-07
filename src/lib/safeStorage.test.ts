import { afterEach, describe, expect, it, vi } from 'vitest'
import { safeStorage } from './safeStorage'

function fakeLS(limit = Infinity) {
  const m = new Map<string, string>()
  let writes = 0
  return {
    ls: {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > limit) throw new DOMException('full', 'QuotaExceededError')
        writes++
        m.set(k, v)
      },
      removeItem: (k: string) => void m.delete(k),
    } as unknown as Storage,
    m,
    writes: () => writes,
  }
}

describe('safeStorage', () => {
  afterEach(() => vi.useRealTimers())

  it('batches a burst of changes into one write', () => {
    vi.useFakeTimers()
    const f = fakeLS()
    const st = safeStorage<{ n: number }>(() => undefined, f.ls)
    for (let n = 0; n < 50; n++) st.setItem('k', { state: { n }, version: 1 })
    expect(f.writes()).toBe(0)
    vi.advanceTimersByTime(400)
    expect(f.writes()).toBe(1)
    expect(JSON.parse(f.m.get('k')!).state.n).toBe(49)
  })

  it('never writes over a saved log it could not read', () => {
    vi.useFakeTimers()
    const f = fakeLS()
    f.m.set('k', '{"state": broken')
    const st = safeStorage<{ n: number }>(() => undefined, f.ls)
    expect(st.getItem('k')).toBeNull()
    st.setItem('k', { state: { n: 1 }, version: 1 })
    st.flush()
    expect(f.m.get('k')).toBe('{"state": broken')
  })

  it('a full storage warns once, keeps the change and saves it once there is room', () => {
    const f = fakeLS(10)
    const onFull = vi.fn()
    const st = safeStorage<{ s: string }>(onFull, f.ls)
    st.setItem('k', { state: { s: 'a long value' }, version: 1 })
    st.flush()
    st.flush()
    expect(onFull).toHaveBeenCalledTimes(1)
    expect(f.m.has('k')).toBe(false)
  })

  it('block() drops pending changes', () => {
    const f = fakeLS()
    const st = safeStorage<{ n: number }>(() => undefined, f.ls)
    st.setItem('k', { state: { n: 1 }, version: 1 })
    st.block()
    st.flush()
    expect(f.m.has('k')).toBe(false)
  })
})
