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

/** Minimal launch: a single line draws itself into the mark, holds, then dissolves. Tap to skip. */
export function Boot({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false)
  useEffect(() => {
    const a = setTimeout(() => setOut(true), HOLD_MS)
    return () => clearTimeout(a)
  }, [])
  useEffect(() => {
    if (!out) return
    const b = setTimeout(onDone, EXIT_MS)
    return () => clearTimeout(b)
  }, [out, onDone])

  return (
    <div className={`boot ${out ? 'out' : ''}`} onClick={() => setOut(true)}>
      <div className="boot-inner">
        <LogoMark size={128} animate />
      </div>
    </div>
  )
}
