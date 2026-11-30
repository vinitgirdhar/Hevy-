import { describe, expect, it } from 'vitest'
import { FORM_CUES } from './formCues'
import { EXERCISE_IMAGES } from './exerciseImages'

describe('form cues', () => {
  it('cover every exercise that has a demo photo', () => {
    const missing = [...EXERCISE_IMAGES].filter((id) => !FORM_CUES[id])
    expect(missing).toEqual([])
  })
  it('stay short enough to read between sets', () => {
    for (const [id, cues] of Object.entries(FORM_CUES)) {
      expect(cues.length, id).toBeGreaterThanOrEqual(3)
      expect(cues.length, id).toBeLessThanOrEqual(4)
      for (const c of cues) expect(c.replace(/\*\*/g, '').split(' ').length, `${id}: ${c}`).toBeLessThanOrEqual(14)
    }
  })
  it('highlight at least one key point per exercise', () => {
    for (const [id, cues] of Object.entries(FORM_CUES))
      expect(
        cues.some((c) => c.includes('**')),
        id,
      ).toBe(true)
  })
})
