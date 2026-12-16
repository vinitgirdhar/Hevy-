import { describe, expect, it } from 'vitest'
import { formatCode, newRecoveryCode, normalizeCode } from './recoveryCode'

describe('recovery code', () => {
  it('is 16 unambiguous characters', () => {
    const c = newRecoveryCode()
    expect(c).toMatch(/^[2-9A-HJKMNP-Z]{16}$/)
    expect(newRecoveryCode()).not.toBe(c)
  })
  it('round-trips however it is typed', () => {
    const c = newRecoveryCode()
    expect(normalizeCode(formatCode(c))).toBe(c)
    expect(normalizeCode(' ' + formatCode(c).toLowerCase().replace(/-/g, ' '))).toBe(c)
    expect(formatCode('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS')
  })
})
