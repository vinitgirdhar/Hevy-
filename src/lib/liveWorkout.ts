import { useStore } from '../store'
import { fmtTime } from './format'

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

async function show(): Promise<void> {
  const a = useStore.getState().active
  if (!a || !('Notification' in window) || Notification.permission !== 'granted') return
  const done = a.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0)
  const rest = a.restEnd && a.restEnd > Date.now() ? ` · rest ends ${fmtTime(a.restEnd)}` : ''
  const body = `Started ${fmtTime(a.startedAt)} · ${done} set${done === 1 ? '' : 's'} done${rest}`
  const opts: NotificationOptions = { body, tag: TAG, silent: true, requireInteraction: true, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' }
  const reg = await registration()
  if (reg) await reg.showNotification(`${a.name} in progress`, opts)
  else new Notification(`${a.name} in progress`, opts)
}

async function clear(): Promise<void> {
  const reg = await registration()
  const list = (await reg?.getNotifications({ tag: TAG })) ?? []
  list.forEach((n) => n.close())
}

export function watchLiveWorkout(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') show().catch(() => undefined)
    else clear().catch(() => undefined)
  })
  // finishing or discarding removes the notification
  useStore.subscribe((s, prev) => {
    if (prev.active && !s.active) clear().catch(() => undefined)
  })
}
