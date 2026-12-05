import { useStore } from '../store'
import { fmtTime } from './format'
import { isIOS } from './install'
import type { Session } from '../types'

/**
 * Keeps a running workout visible when the app is in the background.
 * The workout itself never stops: its start time, sets and rest timer are saved on the device,
 * so the clock is right whenever you come back. On top of that, when you leave the app mid-workout
 * we post a quiet "Workout in progress" notification (Android, desktop, and iPhone Home Screen apps on iOS 16.4+).
 * iOS doesn't let web apps use Live Activities / the Dynamic Island.
 */
const TAG = 'hevy-workout'
// only post once the app has really been left: the permission popup, Control Center, a notification
// shade pull or app-switcher peek all flash "hidden" for a moment while you're still in the app
const AWAY_MS = 2000
let askedAt = 0

export async function askWorkoutNotifications(): Promise<void> {
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      askedAt = Date.now()
      await Notification.requestPermission()
      askedAt = Date.now() // the system popup hides the page; ignore that
    }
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
    requireInteraction: !isIOS, // Android keeps it up; iOS ignores or mishandles sticky web notifications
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
  let timer: number | undefined
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (document.visibilityState === 'hidden') {
      if (Date.now() - askedAt < 3000) return
      // iOS pauses a backgrounded web app almost at once, so a timer may never fire there: post now
      // (once per workout). Android keeps running, so wait and make sure you've really left.
      if (isIOS) show().catch(() => undefined)
      else
        timer = window.setTimeout(() => {
          if (document.visibilityState === 'hidden') show().catch(() => undefined)
        }, AWAY_MS)
      return
    }
    // back in the app. Android replaces and clears notifications reliably, so it may post again on the
    // next leave; iOS often can't remove a web notification, so there it stays one per workout
    clear().catch(() => undefined)
    if (!isIOS) localStorage.removeItem(POSTED)
  })
  // finishing or discarding removes the notification
  useStore.subscribe((s, prev) => {
    if (prev.active && !s.active) {
      localStorage.removeItem(POSTED)
      clear().catch(() => undefined)
    }
  })
}
