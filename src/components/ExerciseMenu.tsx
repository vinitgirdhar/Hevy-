import type { LucideIcon } from 'lucide-react'

export interface ExerciseMenuItem {
  icon: LucideIcon
  label: string
  danger?: boolean
  onClick: () => void
}

/** The "…" menu on an exercise card; `x` is the button's right edge. */
export function ExerciseMenu({ x, y, items, onClose }: { x: number; y: number; items: ExerciseMenuItem[]; onClose: () => void }) {
  return (
    <div className="tag-scrim" onPointerDown={onClose}>
      <div
        className="tag-menu ex-menu"
        role="menu"
        style={{ left: Math.max(8, x - 216), top: Math.min(y, window.innerHeight - 170) }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {items.map(({ icon: Icon, label, danger, onClick }) => (
          <button
            key={label}
            role="menuitem"
            className={danger ? 'danger' : ''}
            onClick={() => {
              onClose()
              onClick()
            }}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
