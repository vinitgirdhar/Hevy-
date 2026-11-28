import { useEffect, useState } from 'react'

export const APP_NAME = 'HEVY'

/** The HEVY mark: one continuous line that runs flat, then breaks upward at a sharp edge — progress. */
export function LogoMark({ size = 96, animate = false }: { size?: number; animate?: boolean }) {
  return (
    <svg className={`mark ${animate ? 'animate' : ''}`} viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d="M20 67 H52 L80 33" />
    </svg>
  )
}

const HOLD_MS = 1500
const EXIT_MS = 500

// Home Screen app: the mark just flashes, then the app is there
const QUICK_HOLD_MS = 200
const QUICK_EXIT_MS = 220

/**
 * Minimal launch: a single line draws itself into the mark, holds, then dissolves. Tap to skip.
 * `quick` (installed app): the finished mark shows for a blink and fades straight into the app.
 */
export function Boot({ onDone, quick = false }: { onDone: () => void; quick?: boolean }) {
  const [out, setOut] = useState(false)
  useEffect(() => {
    const a = setTimeout(() => setOut(true), quick ? QUICK_HOLD_MS : HOLD_MS)
    return () => clearTimeout(a)
  }, [quick])
  useEffect(() => {
    if (!out) return
    const b = setTimeout(onDone, quick ? QUICK_EXIT_MS : EXIT_MS)
    return () => clearTimeout(b)
  }, [out, onDone])

  return (
    <div className={`boot ${quick ? 'quick' : ''} ${out ? 'out' : ''}`} onClick={() => setOut(true)}>
      <div className="boot-inner">
        <LogoMark size={128} animate={!quick} />
      </div>
    </div>
  )
}
