/**
 * Isometric "set tracker" plate with glowing sliders and light beams — empty state for an exercise with no sets.
 * Pure SVG, coloured from the accent so it matches every theme.
 */
const C = 0.7071
const SQUASH = 0.58
const iso = (x: number, y: number): [number, number] => [150 + (x - y) * C, 175 + (x + y) * C * SQUASH]

const TRACKS = [-42, 0, 42]
// knob positions along each track; null = plain grey knob
const KNOBS: Array<{ track: number; x: number; glow?: 'accent' | 'orange' }> = [
  { track: 0, x: -38 },
  { track: 0, x: 8 },
  { track: 1, x: -20 },
  { track: 1, x: 34 },
  { track: 2, x: 44, glow: 'accent' },
  { track: 2, x: -30 },
  { track: 1, x: 70, glow: 'orange' },
]

export function EmptySets({ title, subtitle }: { title: string; subtitle: string }) {
  const beams = KNOBS.filter((k) => k.glow).map((k) => ({ ...k, at: iso(k.x, TRACKS[k.track]) }))
  return (
    <div className="empty-sets">
      <svg viewBox="0 0 300 290" width="100%" style={{ maxWidth: 330 }} aria-hidden>
        <defs>
          <pattern id="es-dots" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="var(--text-3)" />
          </pattern>
          <radialGradient id="es-fade">
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="es-mask">
            <rect width="300" height="290" fill="url(#es-fade)" />
          </mask>
          <linearGradient id="es-beam-accent" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.55" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="es-beam-orange" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ff9f0a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ff9f0a" stopOpacity="0" />
          </linearGradient>
          <pattern id="es-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="4" stroke="var(--text-3)" strokeWidth="0.6" opacity="0.35" />
          </pattern>
        </defs>

        <rect x="20" y="10" width="260" height="270" fill="url(#es-dots)" mask="url(#es-mask)" opacity="0.6" />

        {/* plate: thickness, then top face */}
        <g transform={`translate(150 183) scale(1 ${SQUASH}) rotate(45)`}>
          <rect x="-96" y="-96" width="192" height="192" rx="26" fill="#0e0e10" stroke="var(--sep)" />
        </g>
        <g transform={`translate(150 175) scale(1 ${SQUASH}) rotate(45)`}>
          <rect x="-96" y="-96" width="192" height="192" rx="26" fill="#1b1b1e" stroke="rgba(255,255,255,.14)" />
          <rect x="-96" y="-96" width="192" height="192" rx="26" fill="url(#es-hatch)" />
          {TRACKS.map((y) => (
            <rect key={y} x="-82" y={y - 13} width="164" height="26" rx="13" fill="#111113" stroke="rgba(255,255,255,.1)" />
          ))}
          {KNOBS.map((k, i) => (
            <rect
              key={i}
              x={k.x - 13}
              y={TRACKS[k.track] - 8}
              width="26"
              height="16"
              rx="8"
              className={k.glow ? `es-knob ${k.glow}` : undefined}
              fill={k.glow === 'accent' ? 'var(--accent)' : k.glow === 'orange' ? '#ff9f0a' : '#3a3a3f'}
            />
          ))}
        </g>

        {beams.map((b) => (
          <g key={b.glow} className="es-beam">
            <rect x={b.at[0] - 11} y={b.at[1] - 150} width="22" height="150" fill={`url(#es-beam-${b.glow})`} />
            <line x1={b.at[0] - 11} y1={b.at[1] - 150} x2={b.at[0] - 11} y2={b.at[1]} stroke={b.glow === 'accent' ? 'var(--accent)' : '#ff9f0a'} strokeOpacity="0.3" />
            <line x1={b.at[0] + 11} y1={b.at[1] - 150} x2={b.at[0] + 11} y2={b.at[1]} stroke={b.glow === 'accent' ? 'var(--accent)' : '#ff9f0a'} strokeOpacity="0.3" />
          </g>
        ))}
        <circle className="es-spark" cx={beams[0].at[0]} cy={beams[0].at[1] - 70} r="2.4" fill="var(--accent)" />
      </svg>
      <h3>{title}</h3>
      <p>{subtitle}</p>
    </div>
  )
}
