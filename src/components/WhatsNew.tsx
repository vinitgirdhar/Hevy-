import { useState } from 'react'
import { Flame, Medal, PartyPopper, Sparkles } from './icons'
import { haptic } from '../lib/haptics'

/**
 * One-time "What's new" sheet. Shown once per release id on launch; bump WHATS_NEW_ID and edit ITEMS
 * for the next update. New users skip it (onboarding marks it seen).
 */
export const WHATS_NEW_ID = '2026-12-24'
const KEY = 'hevy-whats-new'

const ITEMS = [
  {
    icon: Sparkles,
    title: 'A sharper look',
    text: 'New typeface, new icons and quicker, springier animations across the whole app.',
  },
  {
    icon: PartyPopper,
    title: 'Beat a record, see it right away',
    text: 'It pops up the moment you tick the set, and every workout now ends with a proper finish.',
  },
  {
    icon: Flame,
    title: 'A streak that burns',
    text: 'Tap the flame on the Sets screen to see it.',
  },
  {
    icon: Medal,
    title: 'Levels and badges',
    text: 'A little extra for those who like it, at the bottom of the Streak screen.',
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
        <p className="wn-kicker">Version {__BUILD__.split(' ')[0]}</p>
        <h2>What's new</h2>
        <ul>
          {ITEMS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="wn-icon" size={22} />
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
