import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Share } from 'lucide-react'
import { useExerciseMap, useStore } from '../store'
import { NavHeader, Segmented, toast } from '../components/ui'
import { cssVar } from '../components/BodyMap'
import { canvasBlob, drawSticker, stickerData, type StickerInk } from '../lib/shareCard'
import { haptic } from '../lib/haptics'

const INK_KEY = 'hevy-sticker-ink'

function initialInk(): StickerInk {
  return localStorage.getItem(INK_KEY) === 'dark' ? 'dark' : 'light'
}

/** Story sticker for a finished workout: copy as transparent PNG, then paste into an Instagram / Snapchat story. */
export function ShareWorkout({ id }: { id: string }) {
  const session = useStore((s) => s.sessions.find((x) => x.id === id))
  const all = useStore((s) => s.sessions)
  const accent = useStore((s) => s.profile.accent)
  const exMap = useExerciseMap()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ink, setInk] = useState<StickerInk>(initialInk)
  const data = useMemo(() => (session ? stickerData(session, all, exMap) : undefined), [session, all, exMap])

  useEffect(() => {
    if (!data || !canvas.current) return
    drawSticker(canvas.current, data, ink, cssVar('--accent'))
    localStorage.setItem(INK_KEY, ink)
  }, [data, ink, accent])

  if (!session || !data) return <NavHeader title="Share" />

  // Both actions must start synchronously inside the tap — iOS rejects clipboard/share calls after an await.
  const copy = () => {
    haptic()
    const blob = canvasBlob(canvas.current!)
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return share()
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': blob })])
      .then(() => toast('Copied — paste it into your story'))
      .catch(() => toast('Copy blocked here — use Share instead'))
  }

  const share = () => {
    canvasBlob(canvas.current!)
      .then((blob) => {
        const file = new File([blob], `hevy-${session.name.replace(/\W+/g, '-').toLowerCase()}.png`, { type: 'image/png' })
        if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(file)
        a.download = file.name
        a.click()
      })
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) toast('Could not share the image')
      })
  }

  return (
    <div className="scroll">
      <NavHeader title="Share Workout" />
      <div className={`sticker-stage ${ink}`}>
        <canvas ref={canvas} className="sticker" aria-label="Workout sticker preview" />
      </div>
      <div style={{ margin: '14px 0' }}>
        <Segmented<StickerInk>
          value={ink}
          onChange={setInk}
          options={[
            ['light', 'White ink'],
            ['dark', 'Black ink'],
          ]}
        />
      </div>
      <div className="stack">
        <button className="btn" onClick={copy}>
          <Copy size={19} /> Copy Sticker
        </button>
        <button className="btn secondary" onClick={share}>
          <Share size={19} /> Share or Save
        </button>
      </div>
      <p className="tiny" style={{ textAlign: 'center', margin: '16px 20px 0', lineHeight: 1.5 }}>
        Transparent PNG — no background. Open an Instagram or Snapchat story, tap the screen and choose <b>Paste</b> (or the sticker prompt) — it drops in as a movable sticker.
      </p>
    </div>
  )
}
