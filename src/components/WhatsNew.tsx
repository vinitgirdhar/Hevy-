import { useState } from 'react'
import { CloudDownload, Wallpaper } from 'lucide-react'
import { haptic } from '../lib/haptics'

/**
 * One-time "What's new" sheet. Shown once per release id on launch; bump WHATS_NEW_ID and edit ITEMS
 * for the next update. New users skip it (onboarding marks it seen).
 */
export const WHATS_NEW_ID = '2026-12-17'
const KEY = 'hevy-whats-new'

const ITEMS = [
  {
    icon: CloudDownload,
    title: 'Restore on a new phone',
    text: 'Your recovery code is in Settings, under Data. Save it somewhere safe. On a new phone, tap Restore and enter it to get your workouts back.',
  },
  {
    icon: Wallpaper,
    title: 'Background studio',
    text: 'Swipe through 10 live gradients in full screen and see your workout on each one. Settings > Appearance > Background.',
  },
]

export const markWhatsNewSeen = (): void => localStorage.setItem(KEY, WHATS_NEW_ID)

export function WhatsNew() {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== WHATS_NEW_ID)
  if (!open) return null
  const close = () => {
    haptic()
    markWhatsNewSeen()
    setOpen(false)
  }
  return (
    <div className="confirm-layer wn-layer" onClick={close}>
      <div className="wn-sheet" role="dialog" aria-label="What's new" onClick={(e) => e.stopPropagation()}>
        <p className="wn-kicker">Update</p>
        <h2>What's new</h2>
        <ul>
          {ITEMS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="wn-icon" size={22} strokeWidth={1.9} />
              <div>
                <b>{title}</b>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>
        <button className="wn-ok" onClick={close}>
          Got it
        </button>
      </div>
    </div>
  )
}
