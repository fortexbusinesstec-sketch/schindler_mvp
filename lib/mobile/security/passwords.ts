import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const SCRYPT_N = 16_384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SALT_BYTES = 16
const DERIVED_KEY_BYTES = 32
const SCRYPT_MAX_MEMORY = 32 * 1024 * 1024
const PASSWORD_HASH_PATTERN = /^scrypt\$16384\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/

async function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, DERIVED_KEY_BYTES, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: SCRYPT_MAX_MEMORY,
    }, (error, derivedKey) => {
      if (error) {
        reject(error)
        return
      }

      resolve(derivedKey)
    })
  })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derivedKey = await deriveKey(password, salt)

  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`
}

export function isPasswordHash(value: unknown): value is string {
  return typeof value === 'string' && PASSWORD_HASH_PATTERN.test(value)
}

export async function verifyPassword(password: string, encoded: unknown): Promise<boolean> {
  if (typeof password !== 'string' || !isPasswordHash(encoded)) {
    return false
  }

  const match = PASSWORD_HASH_PATTERN.exec(encoded)
  if (!match) {
    return false
  }

  const [, encodedSalt, encodedDerivedKey] = match
  const salt = Buffer.from(encodedSalt, 'base64url')
  const expected = Buffer.from(encodedDerivedKey, 'base64url')

  if (salt.length !== SALT_BYTES || expected.length !== DERIVED_KEY_BYTES) {
    return false
  }

  const actual = await deriveKey(password, salt)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
