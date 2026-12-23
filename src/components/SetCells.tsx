import { useState } from 'react'
import { Check } from 'lucide-react'
import { fmtNum } from '../lib/format'
import { tick } from '../lib/haptics'
import { fromShown, toShown, weightUnit } from '../lib/units'
import type { SetEntry } from '../types'

// set types, like Hevy: tap a set's number to mark it
export type SetKind = 'warmup' | 'working' | 'failure' | 'drop'
export const KIND_OF = (x: SetEntry): SetKind => (x.warmup ? 'warmup' : x.tag === 'failure' ? 'failure' : x.tag === 'drop' ? 'drop' : 'working')
const KIND_PATCH: Record<SetKind, Partial<SetEntry>> = {
  warmup: { warmup: true, tag: undefined },
  working: { warmup: undefined, tag: undefined },
  failure: { warmup: undefined, tag: 'failure' },
  drop: { warmup: undefined, tag: 'drop' },
}
const KIND_MENU: Array<[SetKind, string, string]> = [
  ['warmup', 'W', 'Warm-up'],
  ['working', '1', 'Working set'],
  ['failure', 'F', 'Failure'],
  ['drop', 'D', 'Drop set'],
]
export function num(v: string): number {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/**
 * Weight box: shows and takes the chosen unit, stores kg. Keeps what you typed while you're in it,
 * so "22." or "45.0" don't get tidied away mid-entry.
 */
export function WeightCell({ kg, hint, onChange, bw }: { kg: number; hint?: number; onChange: (kg: number) => void; bw?: boolean }) {
  const [draft, setDraft] = useState<string>()
  const shown = kg ? String(toShown(kg)) : ''
  return (
    <input
      className="cell"
      inputMode="decimal"
      placeholder={hint ? (bw ? '+' : '') + fmtNum(toShown(hint)) : bw ? 'BW' : '0'}
      value={draft ?? shown}
      onFocus={() => setDraft(shown)}
      onBlur={() => setDraft(undefined)}
      onChange={(ev) => {
        const v = ev.target.value.replace(/[^\d.,]/g, '')
        setDraft(v)
        onChange(fromShown(num(v)))
      }}
      aria-label={bw ? `Added weight in ${weightUnit()} (body weight counts on its own)` : `Weight in ${weightUnit()}`}
    />
  )
}

interface SetKindMenuProps {
  x: number
  y: number
  current: SetKind
  /** superset rows can't become drop sets (a drop set hangs off its own exercise) */
  noDrop?: boolean
  /** the number this set gets as a working set */
  num: number
  onPick: (patch: Partial<SetEntry>) => void
  onClose: () => void
}

/** Little menu on a set's number: working, warm-up, failure, drop. */
export function SetKindMenu({ x, y, current, noDrop, num: n, onPick, onClose }: SetKindMenuProps) {
  return (
    <div className="tag-scrim" onPointerDown={onClose}>
      <div
        className="tag-menu"
        role="menu"
        style={{ left: Math.min(x, window.innerWidth - 216), top: Math.min(y, window.innerHeight - 230) }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {KIND_MENU.filter(([k]) => !(k === 'drop' && noDrop)).map(([k, badge, name]) => (
          <button
            key={k}
            role="menuitemradio"
            aria-checked={current === k}
            className={current === k ? 'on' : ''}
            onClick={() => {
              tick()
              onPick(KIND_PATCH[k])
              onClose()
            }}
          >
            <i className={`set-num ${k}`}>{k === 'working' ? n || 1 : badge}</i>
            <span>{name}</span>
            {current === k && <Check size={17} strokeWidth={2.6} />}
          </button>
        ))}
      </div>
    </div>
  )
}
