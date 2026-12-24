import { useEffect, useState } from 'react'

const STALE_MS = 60_000

/**
 * The time screens should count from: refreshed when you come back to the app after a minute or more, and at
 * midnight. An installed app stays open for days, so without this "Today" and recovery stay on the old day.
 */
export function useReturn(): number {
  const [at, setAt] = useState(Date.now())
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') setAt((t) => (Date.now() - t > STALE_MS ? Date.now() : t))
    }
    const midnight = new Date(at).setHours(24, 0, 1, 0)
    const timer = setTimeout(() => setAt(Date.now()), midnight - Date.now())
    document.addEventListener('visibilitychange', back)
    addEventListener('pageshow', back)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      removeEventListener('pageshow', back)
    }
  }, [at])
  return at
}
