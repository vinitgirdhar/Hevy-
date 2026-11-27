import { create } from 'zustand'

/** Chrome/Edge/Android fire this when the app can be installed; we keep it to show our own Install button. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface InstallState {
  deferred?: InstallPromptEvent
  installed: boolean
}

export const useInstall = create<InstallState>()(() => ({
  installed: window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
}))

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  useInstall.setState({ deferred: e as InstallPromptEvent })
})
window.addEventListener('appinstalled', () => useInstall.setState({ deferred: undefined, installed: true }))

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export async function promptInstall(): Promise<boolean> {
  const e = useInstall.getState().deferred
  if (!e) return false
  await e.prompt()
  const { outcome } = await e.userChoice
  useInstall.setState({ deferred: undefined })
  return outcome === 'accepted'
}
