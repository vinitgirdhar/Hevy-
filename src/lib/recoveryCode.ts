const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ' // no 0/O, 1/I/L

/** 16 random characters (~79 bits), shown as XXXX-XXXX-XXXX-XXXX. */
export function newRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

/** Accepts the code however it was typed: lower case, spaces, dashes. */
export const normalizeCode = (raw: string): string => raw.toUpperCase().replace(/[^0-9A-Z]/g, '')

export const formatCode = (code: string): string => code.match(/.{1,4}/g)?.join('-') ?? code
