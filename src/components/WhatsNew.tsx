import { useState } from 'react'
import { Flame, MoonStar, ShieldCheck, Smartphone, Tag } from 'lucide-react'
import { haptic } from '../lib/haptics'

/**
 * One-time "What's new" sheet. Shown once per release id on launch; bump WHATS_NEW_ID and edit ITEMS
 * for the next update. New users skip it (onboarding marks it seen).
 */
export const WHATS_NEW_ID = '2026-12-08'
const KEY = 'hevy-whats-new'

const ITEMS = [
  {
    icon: Tag,
    title: 'Tag every set',
    text: 'Tap a set number to mark it Warm-up, Failure or Drop set. Superset sets too.',
  },
  {
    icon: ShieldCheck,
    title: 'Faster and safer',
    text: 'Smooth even with years of history, and your workouts are protected if the app closes suddenly.',
  },
  {
    icon: Flame,
    title: 'Rate your workout',
    text: 'Slide the dial when you finish. Go all out and it catches fire.',
  },
  {
    icon: MoonStar,
    title: 'Screensaver your way',
    text: 'Turn the workout screensaver off right from the standby screen, or in Settings.',
  },
  {
    icon: Smartphone,
    title: 'Normal screen',
    text: 'No more full screen during workouts. Your status bar stays put.',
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
