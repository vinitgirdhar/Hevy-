import { create } from 'zustand'
import { haptic } from '../lib/haptics'

/**
 * In-app confirmation sheet. Replaces window.confirm(), which iOS Home Screen web apps can
 * suppress silently (the button then appears to do nothing).
 */
interface Ask {
  message: string
  ok: string
  destructive: boolean
  resolve: (v: boolean) => void
}

const useConfirm = create<{ ask?: Ask }>()(() => ({}))

export function ask(message: string, opts: { ok?: string; destructive?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirm.getState().ask?.resolve(false)
    useConfirm.setState({ ask: { message, ok: opts.ok ?? 'OK', destructive: opts.destructive ?? false, resolve } })
  })
}

function answer(v: boolean): void {
  const a = useConfirm.getState().ask
  useConfirm.setState({ ask: undefined })
  a?.resolve(v)
}

export function ConfirmHost() {
  const a = useConfirm((s) => s.ask)
  if (!a) return null
  return (
    <div className="confirm-layer" onClick={() => answer(false)}>
      <div className="confirm-sheet" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={a.message}>
        <div className="confirm-card">
          <p>{a.message}</p>
          <button
            className={a.destructive ? 'danger' : ''}
            onClick={() => {
              haptic()
              answer(true)
            }}
          >
            {a.ok}
          </button>
        </div>
        <button className="confirm-cancel" onClick={() => answer(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}
