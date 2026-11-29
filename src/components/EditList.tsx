import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { haptic } from '../lib/haptics'

interface Item {
  id: string
}

interface Props<T extends Item> {
  items: T[]
  /** row body between the minus and the handle */
  render: (item: T) => ReactNode
  label: (item: T) => string
  onMove: (from: number, to: number) => void
  onDelete: (item: T, index: number) => void
}

interface Drag {
  id: string
  from: number
  to: number
  startY: number
  dy: number
  /** row height in screen px */
  h: number
  /** screen px per CSS px (the list sits inside the 0.9-zoomed scroll content) */
  scale: number
}

/**
 * iOS-style edit list: a red minus on the left arms a Delete button, the ≡ handle on the right
 * drags the row; the others slide out of the way as it passes.
 */
export function EditList<T extends Item>({ items, render, label, onMove, onDelete }: Props<T>) {
  const [armed, setArmed] = useState<string>()
  const [drag, setDragState] = useState<Drag | null>(null)
  // pointer events can arrive before React re-renders, so handlers read the live value from a ref
  const live = useRef<Drag | null>(null)
  const setDrag = (d: Drag | null) => {
    live.current = d
    setDragState(d)
  }
  const rows = useRef<Record<string, HTMLDivElement | null>>({})

  const down = (e: PointerEvent<HTMLButtonElement>, id: string, from: number) => {
    const el = rows.current[id]
    if (!el) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // pointer already released: the drag still tracks without capture
    }
    const h = el.getBoundingClientRect().height
    haptic()
    setArmed(undefined)
    setDrag({ id, from, to: from, startY: e.clientY, dy: 0, h, scale: h / el.offsetHeight || 1 })
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = live.current
    if (!drag) return
    const dy = e.clientY - drag.startY
    const to = Math.max(0, Math.min(items.length - 1, drag.from + Math.round(dy / drag.h)))
    if (to !== drag.to) haptic() // tick as it passes a neighbour
    setDrag({ ...drag, dy, to })
  }
  const up = () => {
    const drag = live.current
    if (!drag) return
    if (drag.to !== drag.from) onMove(drag.from, drag.to)
    setDrag(null)
  }

  // where each row sits while one is being dragged (CSS px)
  const shift = (i: number, id: string): number => {
    if (!drag) return 0
    if (id === drag.id) return drag.dy / drag.scale
    const step = drag.h / drag.scale
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -step
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return step
    return 0
  }

  return (
    <>
      {items.map((item, i) => {
        const lifted = drag?.id === item.id
        const on = armed === item.id
        return (
          <div
            key={item.id}
            ref={(el) => {
              rows.current[item.id] = el
            }}
            className={`row edit-row ${lifted ? 'lifted' : ''} ${on ? 'armed' : ''} ${drag ? 'sorting' : ''}`}
            style={{ transform: `translateY(${shift(i, item.id)}px)` }}
          >
            <button
              className="er-minus"
              aria-label={`Delete ${label(item)}`}
              onClick={() => {
                haptic()
                setArmed(on ? undefined : item.id)
              }}
            >
              <i />
            </button>
            {render(item)}
            <div className="er-end">
              <button
                className="er-delete"
                tabIndex={on ? 0 : -1}
                onClick={() => {
                  setArmed(undefined)
                  onDelete(item, i)
                }}
              >
                Delete
              </button>
              <button
                className="er-handle"
                aria-label={`Reorder ${label(item)}`}
                onPointerDown={(e) => down(e, item.id, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
              >
                <i />
                <i />
                <i />
              </button>
            </div>
          </div>
        )
      })}
    </>
  )
}
