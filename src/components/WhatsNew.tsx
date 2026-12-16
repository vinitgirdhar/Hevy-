import { useState } from 'react'
import { ListChecks, Pin, ShieldCheck, TrendingUp, Wallpaper } from 'lucide-react'
import { haptic } from '../lib/haptics'

/**
 * One-time "What's new" sheet. Shown once per release id on launch; bump WHATS_NEW_ID and edit ITEMS
 * for the next update. New users skip it (onboarding marks it seen).
 */
export const WHATS_NEW_ID = '2026-12-16'
const KEY = 'hevy-whats-new'

const ITEMS = [
  {
    icon: ListChecks,
    title: 'Sets that fit you',
    text: 'Routines now lay out as many sets as you did last time, so no empty set is left behind.',
  },
  {
    icon: TrendingUp,
    title: 'Break your plateaus',
    text: 'Stuck on the same weight for 2+ weeks? You get a nudge to add 0.5 to 2.5 kg, or one more rep.',
  },
  {
    icon: Pin,
    title: 'Finish always in reach',
    text: 'The timer and Finish button stay pinned at the top while you scroll your workout.',
  },
  {
    icon: Wallpaper,
    title: 'Gradient backgrounds',
    text: 'Pick from 10 gradients in Settings, under Appearance > Background.',
  },
  {
    icon: ShieldCheck,
    title: 'Bug fixes',
    text: 'Fixed a blank screen that could appear on some older saved data.',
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
