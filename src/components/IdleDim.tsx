import { useEffect, useRef, useState } from 'react'
import { fmtClock } from '../lib/format'
import { useStore } from '../store'
import { toast } from './ui'

const R = 112
const C = 2 * Math.PI * R

interface Props {
  now: number
  startedAt: number
  restEnd: number | null
  restTotal: number
  status: string
  /** idle time before standby; 0 turns it off */
  idleMs: number
  onChange: (idle: boolean) => void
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

/** Clock text where only the digits that change roll in, like the iOS timer. */
function Digits({ text, className }: { text: string; className?: string }) {
  return (
    <b className={`digits num ${className ?? ''}`} aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={`${i}-${ch}`} className={ch === ':' ? 'colon' : 'dg'}>
          {ch}
        </span>
      ))}
    </b>
  )
}

/**
 * Standby screen for the workout logger: after a quiet spell the workout recedes, everything fades to
 * pure black (OLED pixels switch off) and the timer glides up from the rest bar into the middle.
 * Any tap wakes it.
 */
export function IdleDim({ now, startedAt, restEnd, restTotal, status, idleMs, onChange }: Props) {
  const [idle, setIdle] = useState(false)
  const timer = useRef<number>(undefined)
  useWakeLock()

  useEffect(() => onChange(idle), [idle])

  useEffect(() => {
    if (!idleMs) return
    const arm = () => {
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        // keyboard open (a box is focused): you're mid-entry, so stay awake and check again later
        const el = document.activeElement
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable) return arm()
        setIdle(true)
      }, idleMs)
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'input', 'focusin'] as const
    events.forEach((e) => document.addEventListener(e, arm, { capture: true, passive: true }))
    arm()
    return () => {
      clearTimeout(timer.current)
      events.forEach((e) => document.removeEventListener(e, arm, { capture: true }))
    }
  }, [idleMs])

  // rest starting or ending wakes the screen, so the "rest over" moment is never missed
  const resting = restEnd !== null
  useEffect(() => setIdle(false), [resting])

  const left = restEnd ? Math.max(0, restEnd - now) : 0
  const frac = restEnd ? left / Math.max(1, restTotal) : 0
  const clock = fmtClock(now - startedAt)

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
              <span className="idle-label">Rest</span>
              <Digits text={fmtClock(left)} />
            </div>
          </div>
        ) : (
          <>
            <span className="idle-label">Workout</span>
            <Digits text={clock} className="idle-clock" />
          </>
        )}
        <div className="idle-meta">
          {restEnd && <span className="num">Workout {clock}</span>}
          <span>{status}</span>
        </div>
      </div>
      <span className="idle-hint">Tap to wake</span>
      {/* don't want standby at all: switch it off right here (also in Settings → Workout screensaver) */}
      <button
        className="idle-off"
        tabIndex={idle ? 0 : -1}
        onPointerDown={(e) => {
          e.stopPropagation()
          setIdle(false)
          useStore.getState().setProfile({ idleSeconds: 0 })
          toast('Screensaver off. Turn it back on in Settings')
        }}
      >
        Turn off screensaver
      </button>
    </div>
  )
}
