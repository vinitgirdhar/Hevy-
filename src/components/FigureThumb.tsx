import { useEffect, useState } from 'react'
import Body, { type Slug } from 'react-muscle-highlighter'
import { detail, detailDefs } from './muscleDetail'

/**
 * Small body figure for list rows, as a cached image instead of a live SVG.
 *
 * Each live figure is hundreds of paths plus filtered fibre patterns; a list of 180 exercises held
 * tens of thousands of nodes and ran phones out of memory (black screen, app reloads). Here each
 * distinct figure (muscles, colour, body model) is drawn once, cropped to what the row shows, and kept
 * as a small image URL; every row showing it is then one <img>.
 */

export interface FigureSpec {
  gender: 'male' | 'female'
  side: 'front' | 'back'
  colors: Record<Slug, string>
  stroke: string
  /** muscles that get fibre texture */
  lit: string[]
  /** point to centre on, as a fraction of the figure */
  focus: [number, number]
}

// the figure is laid out at 120×240 px; rows show a window around the focus point at (22, 26)
const FIG_W = 120
const FIG_H = 240
const CROP_W = 60
const CROP_H = 64

const cache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
const keyOf = (f: FigureSpec) => JSON.stringify(f)

async function draw(f: FigureSpec): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const markup = renderToStaticMarkup(
    <Body
      data={Object.entries(f.colors).map(([slug, color]) => ({ slug: slug as Slug, color }))}
      gender={f.gender}
      side={f.side}
      border="none"
      defaultStroke={f.stroke}
      defaultStrokeWidth={6}
    />,
  )
  // lay it out off screen once so the fibres can tell left from right, then bake it into one image
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-9999px;top:0;width:${FIG_W}px;height:${FIG_H}px;visibility:hidden;pointer-events:none`
  host.innerHTML = markup
  document.body.appendChild(host)
  try {
    const fig = host.querySelector('svg')
    if (!fig) throw new Error('figure did not render')
    fig.setAttribute('width', String(FIG_W))
    fig.setAttribute('height', String(FIG_H))
    fig.removeAttribute('style')
    detail(fig, new Set(f.lit))
    const [fx, fy] = f.focus
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CROP_W}" height="${CROP_H}" viewBox="${fx * FIG_W - 22} ${fy * FIG_H - 26} ${CROP_W} ${CROP_H}">${detailDefs()}${new XMLSerializer().serializeToString(fig)}</svg>`
    return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  } finally {
    host.remove()
  }
}

function figureUrl(f: FigureSpec): Promise<string> {
  const key = keyOf(f)
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  let p = pending.get(key)
  if (!p) {
    p = draw(f).then((url) => {
      cache.set(key, url)
      pending.delete(key)
      return url
    })
    pending.set(key, p)
  }
  return p
}

export function FigureThumb({ spec }: { spec: FigureSpec }) {
  const key = keyOf(spec)
  const [url, setUrl] = useState(() => cache.get(key))
  useEffect(() => {
    let live = true
    const hit = cache.get(key)
    if (hit) setUrl(hit)
    else
      figureUrl(spec)
        .then((u) => live && setUrl(u))
        .catch(() => undefined) // leave the plain tile: a thumbnail is never worth an error
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return <span className="mini-body">{url && <img src={url} alt="" width={CROP_W} height={CROP_H} decoding="async" draggable={false} />}</span>
}
