/** Tilted stopwatch with a glowing crown and light beam — empty state for Sessions. Pure SVG, accent-tinted. */
export function EmptySessions({ title, subtitle }: { title: string; subtitle: string }) {
  const ticks = Array.from({ length: 48 }, (_, i) => i)
  return (
    <div className="empty-sets">
      <svg viewBox="0 0 300 300" width="100%" style={{ maxWidth: 320 }} aria-hidden>
        <defs>
          <pattern id="sw-dots" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="var(--text-3)" />
          </pattern>
          <radialGradient id="sw-fade">
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="sw-mask">
            <rect width="300" height="300" fill="url(#sw-fade)" />
          </mask>
          <linearGradient id="sw-beam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.55" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="sw-shadow">
            <stop offset="0" stopColor="#000" stopOpacity="0.6" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x="15" y="10" width="270" height="280" fill="url(#sw-dots)" mask="url(#sw-mask)" opacity="0.6" />
        <ellipse cx="160" cy="245" rx="70" ry="12" fill="url(#sw-shadow)" />

        {/* beam above the crown */}
        <g className="es-beam">
          <rect x="139" y="10" width="22" height="88" fill="url(#sw-beam)" />
          <line x1="139" y1="10" x2="139" y2="98" stroke="var(--accent)" strokeOpacity="0.3" />
          <line x1="161" y1="10" x2="161" y2="98" stroke="var(--accent)" strokeOpacity="0.3" />
        </g>
        <circle className="es-spark" cx="150" cy="50" r="2.4" fill="var(--accent)" />

        {/* body: back rim (thickness) then face, tilted for a 3/4 view */}
        <g transform="translate(150 175) rotate(-28) scale(0.78 1)">
          <ellipse cx="14" cy="6" rx="78" ry="78" fill="#101012" stroke="rgba(255,255,255,.28)" strokeWidth="2.5" />
          <ellipse cx="0" cy="0" rx="78" ry="78" fill="#1b1b1e" stroke="rgba(255,255,255,.4)" strokeWidth="2.5" />
          <circle cx="0" cy="0" r="62" fill="#141416" stroke="rgba(255,255,255,.12)" />
          {ticks.map((i) => {
            const a = (i / 48) * Math.PI * 2
            const long = i % 4 === 0
            return (
              <line
                key={i}
                x1={Math.cos(a) * 70}
                y1={Math.sin(a) * 70}
                x2={Math.cos(a) * (long ? 63 : 66)}
                y2={Math.sin(a) * (long ? 63 : 66)}
                stroke="rgba(255,255,255,.35)"
                strokeWidth={long ? 1.6 : 0.8}
              />
            )
          })}
          <g className="sw-hand">
            <line x1="0" y1="0" x2="46" y2="0" stroke="rgba(255,255,255,.75)" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <circle cx="0" cy="0" r="4" fill="rgba(255,255,255,.8)" />
        </g>

        {/* crown + glowing button */}
        <rect x="144" y="96" width="12" height="14" rx="3" fill="#1b1b1e" stroke="rgba(255,255,255,.35)" />
        <ellipse cx="150" cy="98" rx="14" ry="6" fill="var(--accent)" className="es-knob accent" />
      </svg>
      <h3>{title}</h3>
      <p>{subtitle}</p>
    </div>
  )
}
