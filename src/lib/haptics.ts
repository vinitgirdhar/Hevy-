// iOS Safari has no vibrate API, but toggling an <input switch> (iOS 18+) fires the system haptic.
let label: HTMLLabelElement | null = null
let last = 0

export function haptic(): void {
  // one tick per tap even when a screen also calls haptic() for the same press
  if (Date.now() - last < 60) return
  last = Date.now()
  try {
    if (navigator.vibrate) {
      navigator.vibrate(8)
      return
    }
    if (!label) {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      input.id = '__haptic'
      input.style.display = 'none'
      label = document.createElement('label')
      label.htmlFor = '__haptic'
      label.style.display = 'none'
      document.body.append(input, label)
    }
    label.click()
  } catch {
    // haptics are a nicety; never break a tap over them
  }
}

/** A light tick on every tap of a button, row or control, app-wide (Android vibrate, iOS 18+ switch haptic). */
export function watchTaps(): void {
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target instanceof Element ? e.target.closest('button, [role="button"], a[href], select, .row') : null
      if (el && !(el as HTMLButtonElement).disabled) haptic()
    },
    { capture: true },
  )
}
