import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('@/lib/mobile/auth/auth-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/mobile/auth/auth-service')>()
  return {
    ...actual,
    AuthService: class {
      login = mocks.login
      refresh = mocks.refresh
      logout = mocks.logout
    },
  }
})

vi.mock('@/lib/mobile/auth/session-repository', () => ({
  SqlSessionRepository: class {},
}))

import { MobileAuthError } from '@/lib/mobile/auth/auth-service'
import { POST as loginPost } from '@/app/api/mobile/v1/auth/login/route'

describe('mobile authentication login route', () => {
  beforeEach(() => {
    mocks.login.mockReset()
  })

  it('maps malformed JSON and validation failures to 400', async () => {
    const malformed = await loginPost(new Request('https://example.test/api/mobile/v1/auth/login', {
      method: 'POST',
      body: '{',
    }))
    const invalid = await loginPost(new Request('https://example.test/api/mobile/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com' }),
    }))

    expect(malformed.status).toBe(400)
    await expect(malformed.json()).resolves.toMatchObject({ error: { code: 'INVALID_REQUEST' } })
    expect(invalid.status).toBe(400)
    await expect(invalid.json()).resolves.toMatchObject({ error: { code: 'INVALID_REQUEST' } })
  })

  it.each([
    ['INVALID_CREDENTIALS', 401],
    ['UNAUTHORIZED', 401],
    ['FORBIDDEN', 403],
  ] as const)('maps %s to HTTP %i', async (code, status) => {
    mocks.login.mockRejectedValueOnce(new MobileAuthError(code, 'Expected error'))

    const response = await loginPost(new Request('https://example.test/api/mobile/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: 'correct-password' }),
    }))

    expect(response.status).toBe(status)
    await expect(response.json()).resolves.toEqual({ error: { code, message: 'Expected error' } })
  })

  it('maps unexpected authentication failures to the safe 500 response', async () => {
    mocks.login.mockRejectedValueOnce(new Error('database details must not leak'))

    const response = await loginPost(new Request('https://example.test/api/mobile/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: 'correct-password' }),
    }))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' },
    })
  })
})
