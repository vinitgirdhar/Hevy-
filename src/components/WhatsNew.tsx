import { useState } from 'react'
import { Dumbbell, Link2, Sparkles, SquarePen } from 'lucide-react'
import { haptic } from '../lib/haptics'

/**
 * One-time "What's new" sheet. Shown once per release id on launch; bump WHATS_NEW_ID and edit ITEMS
 * for the next update. New users skip it (onboarding marks it seen).
 */
export const WHATS_NEW_ID = '2026-12-23'
const KEY = 'hevy-whats-new'

const ITEMS = [
  {
    icon: SquarePen,
    title: 'Edit past workouts',
    text: 'Open any workout in Sessions and tap Edit. Fix sets, reps, weight, date and time, or add an exercise you forgot.',
  },
  {
    icon: Dumbbell,
    title: 'Weighted or bodyweight',
    text: 'Switch the type of any exercise. Open it, tap the three dots, then Edit exercise.',
  },
  {
    icon: Link2,
    title: 'Superset two exercises',
    text: 'In a workout, tap the three dots on an exercise, then Superset with. You can also pair exercises when you edit a saved workout.',
  },
  {
    icon: Sparkles,
    title: 'New workout rating',
    text: 'Finish a workout and slide to say how it felt, from Easy to Gandfaad.',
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
