/** The phone's "Reduce Motion" setting. */
export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Runs `step` with an eased 0..1 every frame; returns a stop function. Jumps to the end with Reduce Motion on. */
export function tween(ms: number, step: (p: number) => void, done?: () => void): () => void {
  if (reducedMotion()) {
    step(1)
    done?.()
    return () => undefined
  }
  let raf = 0
  let start = 0
  const frame = (t: number) => {
    start ||= t
    const p = Math.min(1, (t - start) / ms)
    step(1 - Math.pow(1 - p, 4))
    if (p < 1) raf = requestAnimationFrame(frame)
    else done?.()
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}
