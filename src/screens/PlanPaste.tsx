import { useRef, useState } from 'react'
import { ClipboardPaste, Wand2 } from '../components/icons'
import { useNav } from '../nav'
import { toast } from '../components/ui'
import { haptic } from '../lib/haptics'
import { clearAwaitingPlan, snoozePlan } from '../lib/planImport'

/**
 * Pop-up that greets you when you come back from ChatGPT / Claude after asking for a plan:
 * one big Paste button (reads the clipboard), with a box as the fallback where the browser blocks that.
 */
export function PlanPaste() {
  const { push, pop } = useNav.getState() // actions only: never re-render on navigation
  const [reply, setReply] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)

  const build = (t: string) => {
    if (!t.trim()) return toast('Paste the AI’s reply first')
    haptic()
    clearAwaitingPlan()
    push({ kind: 'planImport', text: t }, 'sheet')
  }
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText()
      if (!t.trim()) return toast('Nothing copied yet: copy the AI’s whole reply first')
      setReply(t)
      build(t)
    } catch {
      // iOS / some browsers don't let pages read the clipboard: paste into the box instead
      box.current?.focus()
      toast('Long-press the box and tap Paste')
    }
  }

  return (
    <div className="plan-paste">
      <div className="grabber" />
      <span className="pp-icon">
        <Wand2 size={26} />
      </span>
      <h2>Paste your new plan</h2>
      <ol className="pp-steps">
        <li>In ChatGPT or Claude, copy the whole reply</li>
        <li>Tap Paste: HEVY builds the workouts for you</li>
      </ol>
      <button className="btn" onClick={paste}>
        <ClipboardPaste size={20} /> Paste & build workouts
      </button>
      <textarea ref={box} className="field pp-box" placeholder="…or paste the reply here" value={reply} onChange={(e) => setReply(e.target.value)} />
      {reply.trim() && (
        <button className="btn secondary" onClick={() => build(reply)}>
          <Wand2 size={18} /> Build workouts
        </button>
      )}
      <button
        className="pp-later"
        onClick={() => {
          snoozePlan()
          pop()
        }}
      >
        Not now
      </button>
    </div>
  )
}
