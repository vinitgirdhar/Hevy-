import { toast } from '../components/ui'

/**
 * Home Screen apps on iOS stay suspended in memory, so reopening them never reloads the page.
 * On every resume (and every few minutes) compare the live index.html's bundle hash with ours;
 * if a new build is out, reload — all data lives in localStorage, so nothing is lost.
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

  let busy = false
  const check = async (resumed: boolean) => {
    if (busy) return
    busy = true
    try {
      navigator.serviceWorker?.getRegistration().then((r) => r?.update())
      const live = await latestBundle()
      if (live && live !== mine) {
        // one reload per new build per session: if the saved copy somehow didn't refresh, never loop
        if (resumed && sessionStorage.getItem('hevy-reloaded-for') !== live) {
          sessionStorage.setItem('hevy-reloaded-for', live)
          location.reload()
        } else if (resumed) toast('New version ready', { label: 'Update', onClick: () => location.reload() })
        else toast('New version ready', { label: 'Update', onClick: () => location.reload() })
      }
    } catch {
      // offline or tunnel down: keep running the version we have
    } finally {
      busy = false
    }
  }

  // launch: the app opens instantly from the saved copy, so check right away and swap in a newer build
  // (the probe refreshes the saved copy first, so the reload lands on the new version, once)
  check(true)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check(true))
  window.addEventListener('pageshow', (e) => e.persisted && check(true))
  setInterval(() => document.visibilityState === 'visible' && check(false), CHECK_EVERY_MS)
}
