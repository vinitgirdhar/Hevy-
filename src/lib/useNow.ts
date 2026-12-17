import { useEffect, useState } from 'react'

/** Current time, refreshed every `ms` (0 = paused). Keep it in the smallest component that shows a clock:
 *  whatever calls it re-renders on every tick. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!ms) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}
