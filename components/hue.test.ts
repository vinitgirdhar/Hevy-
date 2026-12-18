import { describe, expect, it } from 'vitest'
import { hexToHue, hueToHex } from './HueSlider'

describe('hue helpers', () => {
  it('round-trips every hue', () => {
    for (let h = 0; h < 360; h += 7) expect(Math.abs(hexToHue(hueToHex(h)) - h)).toBeLessThan(1.5)
  })
  it('reads short hex and greys', () => {
    expect(hexToHue('#f00')).toBe(0)
    expect(hexToHue('#888888')).toBe(0)
  })
})
