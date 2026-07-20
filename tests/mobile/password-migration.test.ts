import { describe, expect, it } from 'vitest'

import { shouldSkipPasswordMigration } from '@/lib/mobile/security/password-migration'

describe('password migration', () => {
  it('skips every value beginning with the scrypt marker', () => {
    expect(shouldSkipPasswordMigration('scrypt$unknown$parameters')).toBe(true)
    expect(shouldSkipPasswordMigration('scrypt$16384$8$1$bad$bad')).toBe(true)
    expect(shouldSkipPasswordMigration('legacy-password')).toBe(false)
    expect(shouldSkipPasswordMigration(null)).toBe(true)
  })
})
