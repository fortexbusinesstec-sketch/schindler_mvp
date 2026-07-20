import { describe, expect, it } from 'vitest'

import { hashPassword, isPasswordHash, verifyPassword } from '@/lib/mobile/security/passwords'
import { generateOpaqueToken, hashToken, safeEqual } from '@/lib/mobile/security/tokens'

describe('mobile security primitives', () => {
  it('verifies the correct password and rejects another password', async () => {
    const encoded = await hashPassword('admin123')

    expect(encoded.startsWith('scrypt$')).toBe(true)
    expect(isPasswordHash(encoded)).toBe(true)
    await expect(verifyPassword('admin123', encoded)).resolves.toBe(true)
    await expect(verifyPassword('wrong', encoded)).resolves.toBe(false)
  })

  it('rejects malformed password hashes', async () => {
    expect(isPasswordHash('admin123')).toBe(false)
    await expect(verifyPassword('admin123', 'admin123')).resolves.toBe(false)
    await expect(verifyPassword('admin123', 'scrypt$16384$8$1$bad$bad')).resolves.toBe(false)
  })

  it('generates distinct tokens and persists only their hash', () => {
    const a = generateOpaqueToken()
    const b = generateOpaqueToken()

    expect(a).not.toBe(b)
    expect(hashToken(a)).toMatch(/^[a-f0-9]{64}$/)
  })

  it('compares matching values without accepting different lengths', () => {
    expect(safeEqual('same', 'same')).toBe(true)
    expect(safeEqual('same', 'different')).toBe(false)
  })
})
