import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const SCRYPT_N = 16_384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SALT_BYTES = 16
const DERIVED_KEY_BYTES = 32
const SCRYPT_MAX_MEMORY = 32 * 1024 * 1024
const PASSWORD_HASH_PATTERN = /^scrypt\$16384\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/

type PasswordHash = {
  salt: Buffer
  derivedKey: Buffer
}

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

function parsePasswordHash(value: unknown): PasswordHash | null {
  if (typeof value !== 'string') {
    return null
  }

  const match = PASSWORD_HASH_PATTERN.exec(value)
  if (!match) {
    return null
  }

  const [, encodedSalt, encodedDerivedKey] = match
  const salt = Buffer.from(encodedSalt, 'base64url')
  const derivedKey = Buffer.from(encodedDerivedKey, 'base64url')

  if (
    salt.length !== SALT_BYTES ||
    derivedKey.length !== DERIVED_KEY_BYTES ||
    salt.toString('base64url') !== encodedSalt ||
    derivedKey.toString('base64url') !== encodedDerivedKey
  ) {
    return null
  }

  return { salt, derivedKey }
}

export function isPasswordHash(value: unknown): value is string {
  return parsePasswordHash(value) !== null
}

export async function verifyPassword(password: string, encoded: unknown): Promise<boolean> {
  if (typeof password !== 'string') {
    return false
  }

  const passwordHash = parsePasswordHash(encoded)
  if (!passwordHash) {
    return false
  }

  const actual = await deriveKey(password, passwordHash.salt)
  return actual.length === passwordHash.derivedKey.length && timingSafeEqual(actual, passwordHash.derivedKey)
}
