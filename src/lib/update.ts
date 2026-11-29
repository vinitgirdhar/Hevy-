/**
 * Offline-first updates. The app always opens from the copy saved on the phone (no network wait, no black
 * screen); all data lives on the device. On launch, resume, reconnect and every few minutes we compare the
 * live index.html's bundle hash with ours. A newer build is saved for next launch and, if the app is open,
 * swapped in the moment it goes to the background, so an update is never a visible reload.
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

  // A new build never interrupts you: the probe below already saves the new page for next launch, and an
  // open app switches over the moment you leave it (reloading while hidden), so you never see a reload.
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
    if (document.visibilityState === 'visible') return void check()
    // going to the background with a new build waiting: switch now, unseen (not mid-workout typing)
    if (pending && !document.querySelector('input:focus, textarea:focus')) location.reload()
  })
  window.addEventListener('online', () => check())
  setInterval(() => document.visibilityState === 'visible' && check(), CHECK_EVERY_MS)
}
