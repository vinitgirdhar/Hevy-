import { describe, expect, it } from 'vitest'
import { FORM_CUES } from './formCues'
import { STAPLE_IDS } from './exercises'
import { EXERCISE_IMAGES } from './exerciseImages'

describe('form cues', () => {
  it('cover every main lift that has a demo photo', () => {
    const missing = [...STAPLE_IDS].filter((id) => EXERCISE_IMAGES.has(id) && !FORM_CUES[id])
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
    for (const [id, cues] of Object.entries(FORM_CUES)) expect(cues.some((c) => c.includes('**')), id).toBe(true)
  })
})
