import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Share } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { NavHeader, Segmented, toast } from '../components/ui'
import { canvasBlob, type StickerInk } from '../lib/shareCard'
import { CARD_STYLES, dayCard, drawCard, routineCard, sessionCard, type CardModel, type CardStyle, type CardTheme } from '../lib/cards'
import { BACKDROPS, resolveAccent } from '../theme'
import { sessionsOnDay } from '../brain/stats'
import { haptic, tick } from '../lib/haptics'

export type ShareWhat = { type: 'session'; id: string } | { type: 'routine'; id: string } | { type: 'day'; day: number; title: string }

const STYLE_KEY = 'hevy-card-style'
const INK_KEY = 'hevy-sticker-ink'

/** accent turned by `deg` on the colour wheel: a matching glow trio when no background is picked */
function turn(hex: string, deg: number): string {
  const n = parseInt(hex.slice(1, 7), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  let h = d ? (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0
  h = (h + deg + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const [a, bb, cc] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const hx = (v: number) =>
    Math.round((v + l - c / 2) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${hx(a)}${hx(bb)}${hx(cc)}`
}

function useCard(what: ShareWhat): { model?: CardModel; file: string } {
  const sessions = useStore((s) => s.sessions)
  const routines = useStore((s) => s.routines)
  const profile = useStore((s) => s.profile)
  const ex = useExerciseMap()
  return useMemo(() => {
    const goal = profile.weeklyGoal
    if (what.type === 'session') {
      const s = sessions.find((x) => x.id === what.id)
      return { model: s && sessionCard(s, sessions, ex, profile.name, goal), file: s?.name ?? 'workout' }
    }
    if (what.type === 'routine') {
      const r = routines.find((x) => x.id === what.id)
      return { model: r && routineCard(r, sessions, ex, profile.name, goal), file: r?.name ?? 'plan' }
    }
    return { model: dayCard(what.day, what.title, sessionsOnDay(sessions, what.day), sessions, ex, profile.name, goal), file: what.title }
  }, [what, sessions, routines, profile.name, profile.weeklyGoal, ex])
}

/** Share as an image card (WhatsApp, posts, anywhere) or as a transparent sticker (stories). */
export function ShareCards({ what }: { what: ShareWhat }) {
  const { model, file } = useCard(what)
  const profile = useStore((s) => s.profile)
  const [ink, setInk] = useState<StickerInk>(() => (localStorage.getItem(INK_KEY) === 'dark' ? 'dark' : 'light'))
  const [idx, setIdx] = useState(() =>
    Math.max(
      0,
      CARD_STYLES.findIndex((c) => c.id === localStorage.getItem(STYLE_KEY)),
    ),
  )
  const rail = useRef<HTMLDivElement>(null)
  const canvases = useRef<Array<HTMLCanvasElement | null>>([])
  // a ready PNG per style, so Share runs straight inside the tap (iOS refuses a share started after an await)
  const files = useRef<Partial<Record<CardStyle, File>>>({})
  const [ready, setReady] = useState(0)

  const theme = useMemo<CardTheme>(() => {
    const bd = BACKDROPS.find((b) => b.id === profile.backdrop)
    const accent = resolveAccent(bd ? { accent: profile.accent, accentHex: bd.accent } : profile).hex
    return { accent, colors: bd?.colors ?? [accent, turn(accent, -40), turn(accent, 50)], ink }
  }, [profile, ink])

  // draw one card per frame so opening the sheet never stalls its slide-in
  useEffect(() => {
    if (!model) return
    let cancelled = false
    const slug = file.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'workout'
    const order = CARD_STYLES.map((_, i) => i).sort((a, b) => Math.abs(a - idx) - Math.abs(b - idx))
    let k = 0
    const next = () => {
      if (cancelled || k >= order.length) return
      const i = order[k++]
      const c = canvases.current[i]
      const style = CARD_STYLES[i].id
      if (c) {
        drawCard(c, style, model, theme)
        canvasBlob(c)
          .then((b) => {
            if (cancelled) return
            files.current[style] = new File([b], `${slug}-${style}.png`, { type: 'image/png' })
            setReady((n) => n + 1)
          })
          .catch(() => undefined)
      }
      requestAnimationFrame(next)
    }
    files.current = {}
    requestAnimationFrame(next)
    return () => {
      cancelled = true
    }
    // idx only orders the first paint; changing slides must not redraw everything
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, theme, file])

  // open on the last style used
  useEffect(() => {
    const r = rail.current
    if (r && idx) r.scrollLeft = idx * r.clientWidth
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!model) return <NavHeader title="Share" />
  const cur = CARD_STYLES[idx]

  const onScroll = () => {
    const r = rail.current
    if (!r) return
    const i = Math.round(r.scrollLeft / r.clientWidth)
    if (i !== idx && i >= 0 && i < CARD_STYLES.length) {
      tick()
      setIdx(i)
      localStorage.setItem(STYLE_KEY, CARD_STYLES[i].id)
    }
  }
  const go = (i: number) => rail.current?.scrollTo({ left: i * rail.current.clientWidth, behavior: 'smooth' })

  const share = () => {
    haptic()
    const f = files.current[cur.id]
    if (!f) return toast('One moment, still drawing')
    if (navigator.canShare?.({ files: [f] })) {
      navigator.share({ files: [f] }).catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) toast('Could not share the image')
      })
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f)
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const copy = () => {
    haptic()
    const f = files.current[cur.id]
    if (!f) return toast('One moment, still drawing')
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return share()
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': f })])
      .then(() => toast('Copied — paste it into a story or chat'))
      .catch(() => toast('Copy blocked here — use Share instead'))
  }

  return (
    <div className="scroll share-cards">
      <NavHeader title="Share" />
      <div className="card-rail" ref={rail} onScroll={onScroll}>
        {CARD_STYLES.map((c, i) => (
          <div key={c.id} className={`card-slide ${c.sticker ? `sticker-stage ${ink}` : ''}`}>
            <canvas
              ref={(el) => {
                canvases.current[i] = el
              }}
              className={`card-canvas ${c.id}`}
              aria-label={`${c.label} preview`}
            />
          </div>
        ))}
      </div>
      <div className="card-dots" role="tablist" aria-label="Card style">
        {CARD_STYLES.map((c, i) => (
          <button key={c.id} role="tab" aria-selected={i === idx} aria-label={c.label} className={i === idx ? 'on' : ''} onClick={() => go(i)} />
        ))}
      </div>
      <div className="card-name">
        <b>{cur.label}</b>
        <span>{cur.sticker ? 'Sticker · for stories' : 'Card · no background, works anywhere'}</span>
      </div>
      {cur.id === 'radar' && (
        <div style={{ margin: '4px 0 14px' }}>
          <Segmented<StickerInk>
            value={ink}
            onChange={(v) => {
              setInk(v)
              localStorage.setItem(INK_KEY, v)
            }}
            options={[
              ['light', 'White ink'],
              ['dark', 'Black ink'],
            ]}
          />
        </div>
      )}
      <div className="stack" data-ready={ready}>
        {cur.sticker ? (
          <>
            <button className="btn" onClick={copy}>
              <Copy size={19} /> Copy Sticker
            </button>
            <button className="btn secondary" onClick={share}>
              <Share size={19} /> Share or Save
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={share}>
              <Share size={19} /> Share Image
            </button>
            <button className="btn secondary" onClick={copy}>
              <Copy size={19} /> Copy Image
            </button>
          </>
        )}
      </div>
      <p className="tiny" style={{ textAlign: 'center', margin: '16px 20px 0', lineHeight: 1.5 }}>
        {cur.sticker ? (
          <>
            No background. Open an Instagram or Snapchat story, tap the screen and choose <b>Paste</b>: it drops in as a sticker you can move.
          </>
        ) : (
          <>
            Swipe for more styles. Every card is a PNG with no background, so it sits on your photo in Snapchat or Instagram stories, and sends as a picture on
            WhatsApp.
          </>
        )}
      </p>
    </div>
  )
}
