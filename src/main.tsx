import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { useStore } from './store'
import { applyTheme, watchSystemTheme } from './theme'
import './lib/install'
import { watchForUpdates } from './lib/update'
import { lockStorageToDevice, watchCloudBackup } from './lib/cloud'
import { watchLiveWorkout } from './lib/liveWorkout'
import { CrashGuard } from './components/CrashGuard'
import { watchWorkoutFullscreen } from './lib/workoutFullscreen'
import { watchTaps } from './lib/haptics'
import { setWeightUnit } from './lib/units'

// Apply theme/accent synchronously on every store change, before React re-renders
// (body-map colours read resolved CSS tokens during render).
applyTheme(useStore.getState().profile)
useStore.subscribe((s, prev) => s.profile !== prev.profile && applyTheme(s.profile))
watchSystemTheme(() => useStore.getState().profile)
setWeightUnit(useStore.getState().profile.weightUnit)
useStore.subscribe((s) => setWeightUnit(s.profile.weightUnit))

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // offline cache is optional; the app works without it
  })
}

watchForUpdates()

lockStorageToDevice()
watchLiveWorkout()
watchWorkoutFullscreen()
watchTaps()

// mirror profile, photo, workouts and history to Supabase: on launch, then shortly after every change
watchCloudBackup()

// Show the status-bar fade only while a screen's content is scrolled under the clock.
document.addEventListener(
  'scroll',
  (e) => {
    const el = e.target
    if (el instanceof HTMLElement && el.classList.contains('scroll')) el.parentElement?.classList.toggle('scrolled', el.scrollTop > 4)
  },
  { capture: true, passive: true },
)

// Number fields select their contents on focus, so typing replaces a prefilled value (a routine's
// default 10 reps) instead of appending to it (8 typed into "10" became 108 / 810).
document.addEventListener('focusin', (e) => {
  const el = e.target
  if (!(el instanceof HTMLInputElement) || (el.inputMode !== 'numeric' && el.inputMode !== 'decimal') || !el.value) return
  const selectAll = () => document.activeElement === el && el.setSelectionRange(0, el.value.length)
  selectAll()
  // iOS places the caret after focus (on the tap's mouseup / click), which would undo the selection
  setTimeout(selectAll, 0)
  el.addEventListener('click', selectAll, { once: true })
  el.addEventListener('blur', () => el.removeEventListener('click', selectAll), { once: true })
})

// the app started: stand down the boot safety net in index.html
;(window as Window & { __hevyUp?: boolean; __hevyHeal?: number }).__hevyUp = true
clearTimeout((window as Window & { __hevyHeal?: number }).__hevyHeal)

// Home Screen splash (index.html): hold the logo until 0.5 s after launch, then cut straight to the app
const splash = document.getElementById('splash')
if (splash?.style.display === 'grid') setTimeout(() => splash.remove(), Math.max(0, 500 - performance.now()))
else splash?.remove()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGuard>
      <App />
    </CrashGuard>
  </StrictMode>,
)
