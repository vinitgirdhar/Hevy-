import { useLayoutEffect, useRef } from 'react'
import { tween } from '../lib/motion'

interface Props {
  value: number
  format?: (n: number) => string
  ms?: number
  /** start from here the first time (default: just show the value, and roll only when it changes) */
  from?: number
}

/** A number that rolls to its new value. Writes straight to the page, so it never re-renders the screen. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-US'), ms = 900, from }: Props) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(from ?? value)
  const fmt = useRef(format)
  fmt.current = format
  useLayoutEffect(() => {
    const start = shown.current
    const write = (n: number) => {
      shown.current = n
      if (el.current) el.current.textContent = fmt.current(n)
    }
    write(start)
    if (start === value) return
    return tween(ms, (p) => write(p === 1 ? value : start + (value - start) * p))
  }, [value, ms])
  return <span ref={el} className="num" />
}
