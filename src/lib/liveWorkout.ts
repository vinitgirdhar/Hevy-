import { useStore } from '../store'
import { fmtTime } from './format'
import type { Session } from '../types'

/**
 * Keeps a running workout visible when the app is in the background.
 * The workout itself never stops: its start time, sets and rest timer are saved on the device,
 * so the clock is right whenever you come back. On top of that, when you leave the app mid-workout
 * we post a quiet "Workout in progress" notification (Android, desktop, and iPhone Home Screen apps on iOS 16.4+).
 * iOS doesn't let web apps use Live Activities / the Dynamic Island.
 */
const TAG = 'hevy-workout'

export async function askWorkoutNotifications(): Promise<void> {
  try {
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission()
  } catch {
    // older Safari: notifications unsupported, the in-app timer still works
  }
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined
  return navigator.serviceWorker.getRegistration()
}

// Remembers that this workout's notification is already up, across reloads, so leaving the app
// twice (or iOS firing "hidden" more than once) never stacks a second copy. Cleared when you come back.
const POSTED = 'hevy-workout-notified'

function nextUp(a: Session): string | undefined {
  const exMap = Object.fromEntries(useStore.getState().exercises.map((e) => [e.id, e.name]))
  for (const ex of a.exercises) {
    const i = ex.sets.findIndex((x) => !x.done)
    if (i >= 0) return `Next: ${exMap[ex.exerciseId] ?? 'Exercise'} · set ${i + 1} of ${ex.sets.length}`
  }
  return undefined
}

async function show(): Promise<void> {
  const a = useStore.getState().active
  if (!a || !('Notification' in window) || Notification.permission !== 'granted') return
  if (localStorage.getItem(POSTED) === a.id) return
  localStorage.setItem(POSTED, a.id)
  const all = a.exercises.flatMap((e) => e.sets)
  const done = all.filter((x) => x.done).length
  const lines = [
    `Started ${fmtTime(a.startedAt)} · ${done} of ${all.length} sets done`,
    a.restEnd && a.restEnd > Date.now() ? `Rest ends ${fmtTime(a.restEnd)}` : nextUp(a),
  ].filter(Boolean)
  const opts: NotificationOptions & { timestamp?: number } = {
    body: lines.join('\n'),
    tag: TAG,
    silent: true,
    requireInteraction: true,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    timestamp: a.startedAt, // Android shows "started 12 min ago"
  }
  await clear() // replace, never stack
  const reg = await registration()
  if (reg) await reg.showNotification(`${a.name} · in progress`, opts)
  else new Notification(`${a.name} · in progress`, opts)
}

async function clear(): Promise<void> {
  const reg = await registration()
  const list = (await reg?.getNotifications({ tag: TAG })) ?? []
  list.forEach((n) => n.close())
}

export function watchLiveWorkout(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') show().catch(() => undefined)
    else {
      localStorage.removeItem(POSTED)
      clear().catch(() => undefined)
    }
  })
  // finishing or discarding removes the notification
  useStore.subscribe((s, prev) => {
    if (prev.active && !s.active) {
      localStorage.removeItem(POSTED)
      clear().catch(() => undefined)
    }
  })
}
