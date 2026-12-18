import { haptic } from './haptics'

/** Hue (0–359) to a vivid hex at fixed saturation/lightness. */
export function hueToHex(h: number): string {
  const l = 0.58
  const a = Math.min(l, 1 - l)
  const k = (n: number) => (n + h / 30) % 12
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

/** Hex (#rgb or #rrggbb) to hue in degrees. */
export function hexToHue(hex: string): number {
  let s = hex.replace('#', '')
  if (s.length === 3) s = [...s].map((c) => c + c).join('')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

/** Full-spectrum colour bar: drag anywhere to pick any accent shade. */
export function HueSlider({ value, onChange, label = 'Accent colour' }: { value: string; onChange: (hex: string) => void; label?: string }) {
  const hue = Math.round(hexToHue(value))
  return (
    <div className="hue">
      <input
        type="range"
        min={0}
        max={359}
        step={1}
        value={hue}
        aria-label={label}
        style={{ ['--thumb' as string]: value }}
        onChange={(e) => onChange(hueToHex(Number(e.target.value)))}
        onPointerUp={() => haptic()}
      />
      <div className="hue-meta">
        <span className="hue-dot" style={{ background: value }} />
        <span className="num">{value.toUpperCase()}</span>
      </div>
    </div>
  )
}
