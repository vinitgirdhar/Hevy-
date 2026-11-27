import { haptic } from '../lib/haptics'
import { hexToHue, hueToHex } from '../theme'

/** Full-spectrum colour bar: drag anywhere to pick any accent shade. */
export function HueSlider({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const hue = Math.round(hexToHue(value))
  return (
    <div className="hue">
      <input
        type="range"
        min={0}
        max={359}
        step={1}
        value={hue}
        aria-label="Accent colour"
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
