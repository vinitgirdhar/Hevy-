import { useEffect, useState } from 'react'
import { Copy, ShieldAlert } from 'lucide-react'
import { useStore } from '../store'
import { formatCode } from '../lib/recoveryCode'
import { haptic } from '../lib/haptics'
import { toast } from './ui'

const KEY = 'hevy-recovery-alert'
const WAIT = 10

/**
 * One-time, can't-skip warning: the account lives only in this code. The close button stays locked
 * for 10 seconds and taps outside do nothing, so nobody dismisses it by accident.
 */
export function RecoveryAlert() {
  const code = useStore((s) => s.profile.recoveryCode)
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== '1')
  const [left, setLeft] = useState(WAIT)
  const [copied, setCopied] = useState(false)
  const show = open && !!code // the code appears after the first cloud backup

  useEffect(() => {
    if (!show || left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [show, left])

  if (!show) return null
  const pretty = formatCode(code)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pretty)
      haptic()
      setCopied(true)
      toast('Copied. Paste it in your notes or send it to yourself')
    } catch {
      toast('Copy blocked. Write the code down instead')
    }
  }
  const done = () => {
    if (left > 0) return
    haptic()
    localStorage.setItem(KEY, '1')
    setOpen(false)
  }

  return (
    <div className="confirm-layer wn-layer ra-layer">
      <div className="wn-sheet ra-sheet" role="alertdialog" aria-label="Save your recovery code">
        <p className="ra-kicker">
          <ShieldAlert size={16} strokeWidth={2.4} /> Important
        </p>
        <h2>Save your recovery code</h2>
        <p className="ra-text">
          Your account is linked to this code. If you change or reset your phone, <b>it is the only way to get your workouts back</b>. We can't recover it for
          you.
        </p>
        <button className="ra-code num" onClick={copy} aria-label={`Copy recovery code ${pretty}`}>
          <span>{pretty}</span>
          <Copy size={18} />
        </button>
        <p className="ra-hint">{copied ? 'Copied ✓ Now paste it somewhere safe.' : 'Tap to copy. Also in Settings > Data.'}</p>
        <button className="ra-ok" disabled={left > 0} onClick={done}>
          {left > 0 ? `Read this first · ${left}s` : "I've saved my code"}
        </button>
      </div>
    </div>
  )
}
