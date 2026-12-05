/**
 * Live fire for the top workout rating: tongues of flame rising from the bottom edge, drawn as soft gradient
 * shapes pushed around by animated noise (SVG turbulence + displacement), so they lick, merge and flicker
 * like real fire instead of looping a drawing. A wider, blurred copy underneath gives the warm glow.
 * Purely decorative: no pointer events, hidden from screen readers.
 */
const TONGUES: Array<[cx: number, rx: number, ry: number]> = [
  [40, 46, 120],
  [105, 54, 165],
  [170, 60, 205],
  [230, 60, 220],
  [295, 56, 175],
  [360, 48, 130],
]

function Flames({ id, glow }: { id: string; glow?: boolean }) {
  return (
    <g filter={`url(#${id})`} className={glow ? 'fire-glow' : 'fire-core'}>
      <rect x="-20" y="250" width="440" height="80" fill={`url(#${id}-base)`} />
      {TONGUES.map(([cx, rx, ry], i) => (
        <ellipse key={i} cx={cx} cy={310} rx={rx} ry={ry} fill={`url(#${id}-tongue)`} />
      ))}
    </g>
  )
}

export function FireLayer() {
  return (
    <svg className="fire-layer" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden>
      <defs>
        {(['fl', 'fg'] as const).map((id) => (
          <g key={id}>
            <radialGradient id={`${id}-tongue`} cx="0.5" cy="1" r="1">
              <stop offset="0" stopColor="#fff4c2" />
              <stop offset="0.22" stopColor="#ffc23d" />
              <stop offset="0.5" stopColor="#ff6a13" />
              <stop offset="0.78" stopColor="#d8250a" stopOpacity="0.55" />
              <stop offset="1" stopColor="#7a0c00" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-base`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ff6a13" stopOpacity="0" />
              <stop offset="1" stopColor="#ffb02e" />
            </linearGradient>
            <filter id={id} x="-10%" y="-40%" width="120%" height="160%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="0.011 0.042" numOctaves="3" seed={id === 'fl' ? 4 : 9} result="noise">
                <animate attributeName="baseFrequency" dur="3.2s" values="0.011 0.042;0.015 0.058;0.012 0.047;0.011 0.042" repeatCount="indefinite" />
              </feTurbulence>
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={id === 'fl' ? 70 : 110} xChannelSelector="R" yChannelSelector="G" result="licks" />
              <feGaussianBlur in="licks" stdDeviation={id === 'fl' ? 1.4 : 14} />
            </filter>
          </g>
        ))}
      </defs>
      <Flames id="fg" glow />
      <Flames id="fl" />
    </svg>
  )
}
