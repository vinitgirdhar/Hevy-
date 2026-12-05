/**
 * Offline-first updates. The app always opens from the copy saved on the phone (no network wait, no black
 * screen); all data lives on the device. On launch, resume, reconnect and every few minutes we compare the
 * live index.html's bundle hash with ours. A newer build is saved and opens on the next launch: the app never
 * reloads itself while it's running or in the background (an iPhone Home Screen app restarted behind your
 * back is exactly the kind of surprise we don't want), and phones relaunch backgrounded apps often anyway.
 */
const CHECK_EVERY_MS = 5 * 60 * 1000

function currentBundle(): string | undefined {
  return document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? undefined
}

async function latestBundle(): Promise<string | undefined> {
  // ?update-check bypasses the service worker cache (see public/sw.js)
  const res = await fetch(`/?update-check=${Date.now()}`, { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } })
  if (!res.ok) return undefined
  return (await res.text()).match(/\/assets\/index-[\w-]+\.js/)?.[0]
}

export function watchForUpdates(): void {
  const mine = currentBundle()
  if (!import.meta.env.PROD || !mine) return

  // A new build never interrupts you: the probe below saves the new page, and it opens on the next launch.
  let pending = false
  let busy = false
  const check = async () => {
    if (busy || pending) return
    busy = true
    try {
      navigator.serviceWorker?.getRegistration().then((r) => r?.update())
      const live = await latestBundle()
      if (live && live !== mine) pending = true
    } catch {
      // offline: keep running the version we have; the next check will catch up
    } finally {
      busy = false
    }
  }

  check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
  window.addEventListener('online', () => check())
  setInterval(() => document.visibilityState === 'visible' && check(), CHECK_EVERY_MS)
}
