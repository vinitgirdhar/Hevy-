import { useState } from 'react'
import { createPortal } from 'react-dom'
import { CloudDownload } from 'lucide-react'
import { useStore } from '../store'
import { fetchBackupByCode, formatCode, normalizeCode } from '../lib/cloud'
import { ask } from './Confirm'
import { toast } from './ui'
import { haptic } from '../lib/haptics'
import { markWhatsNewSeen } from './WhatsNew'
import { plural } from '../lib/format'

/** Type a recovery code, pull that account's newest cloud backup onto this phone. */
export function RestoreSheet({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const importData = useStore((s) => s.importData)
  const hasData = useStore((s) => s.sessions.length > 0 || s.routines.length > 0)
  const ready = normalizeCode(code).length === 16

  const restore = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      const data = await fetchBackupByCode(code)
      const what = `${plural(data.sessions.length, 'workout')} and ${plural(data.routines.length, 'routine')}`
      if (hasData && !(await ask(`Replace everything on this phone with ${what} from the cloud?`, { ok: 'Replace', destructive: true }))) return
      haptic()
      markWhatsNewSeen()
      importData(data)
      toast(`Restored ${what}`)
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Restore failed')
    } finally {
      setBusy(false)
    }
  }

  // portal: opened from inside a scrolling page, it must still cover the whole screen
  return createPortal(
    <div className="confirm-layer wn-layer" onClick={onClose}>
      <div className="wn-sheet restore-sheet" role="dialog" aria-label="Restore from cloud" onClick={(e) => e.stopPropagation()}>
        <CloudDownload className="wn-icon" size={30} strokeWidth={1.8} />
        <h2>Restore from cloud</h2>
        <p>Enter the recovery code from your old phone. You'll find it there in Settings, under Data.</p>
        <input
          className="field restore-code num"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          value={code}
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={19}
          onChange={(e) => setCode(formatCode(normalizeCode(e.target.value).slice(0, 16)))}
          onKeyDown={(e) => e.key === 'Enter' && restore()}
        />
        <button className="wn-ok" disabled={!ready || busy} onClick={restore}>
          {busy ? 'Restoring…' : 'Restore'}
        </button>
        <button className="ob-skip restore-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>,
    document.getElementById('root') ?? document.body,
  )
}
