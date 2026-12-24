import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Check, X } from '../components/icons'
import { useStore } from '../store'
import { useNav } from '../nav'
import { BACKDROPS, findBackdrop, resolveAccent } from '../theme'
import { haptic, tick } from '../lib/haptics'

/**
 * Background studio: the whole screen becomes the wallpaper you're looking at. Swipe the orbs and the
 * glows drift and morph into the next colours live; a sample card shows how your workout reads on it.
 */
const PLAIN = { id: '', label: 'Plain', mood: 'Just your theme', accent: '', colors: null }
// the sample card shows the accent this wallpaper will switch the app to
const previewAccent = (hex: string) => {
  if (!hex) return {}
  const a = resolveAccent({ accent: 'yellow', accentHex: hex })
  return { '--accent': a.hex, '--on-accent': a.on }
}
const ALL = [PLAIN, ...BACKDROPS]
const ORB = 58
const GAP = 22

export function BackdropStudio() {
  const { backdrop, setProfile } = useStore(useShallow((s) => ({ backdrop: findBackdrop(s.profile.backdrop)?.id ?? '', setProfile: s.setProfile })))
  const pop = useNav((s) => s.pop)
  const rail = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(() =>
    Math.max(
      0,
      ALL.findIndex((b) => b.id === backdrop),
    ),
  )
  const cur = ALL[i]

  // open on the wallpaper in use
  useEffect(() => {
    rail.current?.scrollTo({ left: i * (ORB + GAP) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onScroll = () => {
    const el = rail.current
    if (!el) return
    const n = Math.min(ALL.length - 1, Math.max(0, Math.round(el.scrollLeft / (ORB + GAP))))
    if (n !== i) {
      tick()
      setI(n)
    }
  }
  const goTo = (n: number) => rail.current?.scrollTo({ left: n * (ORB + GAP), behavior: 'smooth' })

  const inUse = cur.id === backdrop
  const apply = () => {
    haptic()
    setProfile({ backdrop: cur.id || undefined })
    setTimeout(pop, 380)
  }

  const [c1, c2, c3] = cur.colors ?? ['transparent', 'transparent', 'transparent']
  return (
    <div
      className={`studio ${cur.colors ? '' : 'plain'}`}
      style={{ '--s1': c1, '--s2': c2, '--s3': c3, ...previewAccent(cur.accent) } as unknown as CSSProperties}
    >
      <i className="studio-glow a" />
      <i className="studio-glow b" />
      <i className="studio-glow c" />

      <div className="studio-top">
        <button className="studio-close" aria-label="Close" onClick={pop}>
          <X size={20} />
        </button>
        <span>Background</span>
        <i />
      </div>

      <div className="studio-hero" key={cur.id}>
        <h2>{cur.label}</h2>
        <p>{cur.mood}</p>
      </div>

      {/* how a workout reads on it */}
      <div className="studio-card">
        <div className="studio-card-head">
          <b>Bench Press</b>
          <span>Set 3 of 4</span>
        </div>
        <div className="studio-card-row">
          <span className="num">60 kg</span>
          <span className="num">× 8</span>
          <i>
            <Check size={16} />
          </i>
        </div>
        <div className="studio-bar">
          <i />
        </div>
      </div>

      <div className="studio-dock">
        <div className="studio-rail" ref={rail} onScroll={onScroll} role="radiogroup" aria-label="Backgrounds">
          {ALL.map((b, n) => (
            <button
              key={b.id || 'plain'}
              role="radio"
              aria-checked={n === i}
              aria-label={b.label}
              className={`studio-orb ${n === i ? 'on' : ''} ${b.id === backdrop ? 'used' : ''}`}
              style={b.colors ? ({ '--o1': b.colors[0], '--o2': b.colors[1], '--o3': b.colors[2] } as CSSProperties) : undefined}
              onClick={() => goTo(n)}
            />
          ))}
        </div>
        <button className={`studio-use ${inUse ? 'in-use' : ''}`} onClick={inUse ? pop : apply}>
          {inUse ? (
            <>
              <Check size={19} /> In use
            </>
          ) : (
            `Use ${cur.label}`
          )}
        </button>
      </div>
    </div>
  )
}
