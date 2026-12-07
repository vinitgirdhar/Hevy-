import type { PersistStorage, StorageValue } from 'zustand/middleware'

/**
 * Local storage for the store, built so a phone can never lose your log:
 *
 * - Saving is batched: the whole log used to be turned into text and written on every keystroke,
 *   which on a long history (an imported Hevy export) meant megabytes of work per tap. Now changes are
 *   written once things go quiet (300 ms), and straight away when the app is hidden or closed.
 * - If the saved log can't be read (damaged, or a bug), nothing is ever written over it: the app runs
 *   on, but saving stays off until the next launch, so a bad start can't wipe your workouts.
 * - A full storage doesn't crash the app; you get told once, and it keeps retrying.
 */

const QUIET_MS = 300

export interface SafeStorage<S> extends PersistStorage<S> {
  /** write any pending change now */
  flush: () => void
  /** stop all writes for this run (the saved data couldn't be loaded) */
  block: () => void
}

export function safeStorage<S>(onFull: () => void, ls: Storage = localStorage): SafeStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let blocked = false
  let warned = false

  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    if (!pending || blocked) return
    const { name, value } = pending
    try {
      ls.setItem(name, JSON.stringify(value))
      pending = null
      warned = false
    } catch {
      // storage full (or private mode): keep it in memory, tell the user once, retry on the next change
      if (!warned) onFull()
      warned = true
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
    window.addEventListener('pagehide', flush)
  }

  return {
    getItem: (name) => {
      const raw = ls.getItem(name)
      if (raw === null) return null
      try {
        return JSON.parse(raw) as StorageValue<S>
      } catch {
        blocked = true // unreadable: leave it exactly as it is
        return null
      }
    },
    setItem: (name, value) => {
      if (blocked) return
      pending = { name, value }
      clearTimeout(timer)
      timer = setTimeout(flush, QUIET_MS)
    },
    removeItem: (name) => {
      pending = null
      clearTimeout(timer)
      ls.removeItem(name)
    },
    flush,
    block: () => {
      blocked = true
      pending = null
    },
  }
}
