import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { useStore } from './store'
import { applyTheme, watchSystemTheme } from './theme'
import './lib/install'
import { watchForUpdates } from './lib/update'
import { lockStorageToDevice, syncProfile } from './lib/cloud'
import { watchLiveWorkout } from './lib/liveWorkout'

// Apply theme/accent synchronously on every store change, before React re-renders
// (body-map colours read resolved CSS tokens during render).
applyTheme(useStore.getState().profile)
useStore.subscribe((s, prev) => s.profile !== prev.profile && applyTheme(s.profile))
watchSystemTheme(() => useStore.getState().profile)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // offline cache is optional; the app works without it
  })
}

watchForUpdates()

lockStorageToDevice()
watchLiveWorkout()

// mirror the profile to Supabase on launch (covers a failed first sync); offline-safe, silent
if (useStore.getState().profile.onboarded) syncProfile(useStore.getState().profile).catch(() => undefined)

// Show the status-bar fade only while a screen's content is scrolled under the clock.
document.addEventListener(
  'scroll',
  (e) => {
    const el = e.target
    if (el instanceof HTMLElement && el.classList.contains('scroll')) el.parentElement?.classList.toggle('scrolled', el.scrollTop > 4)
  },
  { capture: true, passive: true },
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
