import { useStore } from '../store'

/**
 * Android only: a running workout goes truly full screen (status and navigation bars hidden), like a
 * native workout app. Browsers allow it only from a tap, so we enter on the tap that starts the workout and
 * again on your next tap after Android dropped it (leaving the app, the back gesture). Finishing or
 * discarding the workout returns to normal. iPhone doesn't allow web apps to hide the status bar.
 */
const android = /android/i.test(navigator.userAgent)

export function enterWorkoutFullscreen(): void {
  if (!android || !document.fullscreenEnabled || document.fullscreenElement) return
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined) // refused: carry on normally
}

export function watchWorkoutFullscreen(): void {
  if (!android) return
  // finger-up, not down: on touch screens Chrome only counts the lift as a tap that may go full screen
  document.addEventListener('pointerup', () => useStore.getState().active && enterWorkoutFullscreen(), { capture: true, passive: true })
  useStore.subscribe((s, prev) => {
    if (prev.active && !s.active && document.fullscreenElement) document.exitFullscreen().catch(() => undefined)
  })
}
