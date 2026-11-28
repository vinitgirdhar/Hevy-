import { useEffect, useRef, useState } from 'react'
import { fmtClock } from '../lib/format'

const IDLE_MS = 15000
const R = 112
const C = 2 * Math.PI * R

interface Props {
  now: number
  startedAt: number
  restEnd: number | null
  restTotal: number
  status: string
}

/** Keeps the screen awake during a workout; Wake Lock is unsupported or refused on some devices, which is harmless. */
function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    const grab = () => {
      if (document.visibilityState === 'visible' && 'wakeLock' in navigator)
        navigator.wakeLock
          .request('screen')
          .then((l) => (lock = l))
          .catch(() => undefined)
    }
    grab()
    document.addEventListener('visibilitychange', grab)
    return () => {
      document.removeEventListener('visibilitychange', grab)
      lock?.release().catch(() => undefined)
    }
  }, [])
}

/**
 * Standby screen for the workout logger: after 15 s without a touch everything fades to pure black
 * (OLED pixels switch off) and only the rest timer / workout clock floats in the middle. Any tap wakes it.
 */
export function IdleDim({ now, startedAt, restEnd, restTotal, status }: Props) {
  const [idle, setIdle] = useState(false)
  const timer = useRef<number>(undefined)
  useWakeLock()

  useEffect(() => {
    const arm = () => {
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setIdle(true), IDLE_MS)
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'input'] as const
    events.forEach((e) => document.addEventListener(e, arm, { capture: true, passive: true }))
    arm()
    return () => {
      clearTimeout(timer.current)
      events.forEach((e) => document.removeEventListener(e, arm, { capture: true }))
    }
  }, [])

  // rest starting or ending wakes the screen, so the "rest over" moment is never missed
  const resting = restEnd !== null
  useEffect(() => setIdle(false), [resting])

  const left = restEnd ? Math.max(0, restEnd - now) : 0
  const frac = restEnd ? left / Math.max(1, restTotal) : 0

  return (
    <div
      className={`idle-dim ${idle ? 'on' : ''}`}
      aria-hidden={!idle}
      onPointerDown={(e) => {
        // the waking tap only wakes; it never reaches the buttons underneath
        e.stopPropagation()
        setIdle(false)
      }}
    >
      <div className="idle-center">
        {restEnd ? (
          <div className="idle-ring">
            <svg viewBox="0 0 240 240" width="240" height="240">
              <circle cx="120" cy="120" r={R} className="track" />
              <circle cx="120" cy="120" r={R} className="bar" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
            </svg>
            <div className="idle-ring-text">
              <span className="tiny">Rest</span>
              <b className="num">{fmtClock(left)}</b>
            </div>
          </div>
        ) : (
          <>
            <span className="tiny">Workout</span>
            <b className="idle-clock num">{fmtClock(now - startedAt)}</b>
          </>
        )}
        {restEnd && <span className="idle-sub num">Workout {fmtClock(now - startedAt)}</span>}
        <span className="idle-sub">{status}</span>
      </div>
      <span className="idle-hint tiny">Tap to wake</span>
    </div>
  )
}
