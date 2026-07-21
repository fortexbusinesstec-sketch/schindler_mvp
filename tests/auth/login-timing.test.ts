import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  verifyPassword: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute } }))
vi.mock('@/lib/mobile/security/passwords', () => ({
  isPasswordHash: (value: unknown) => value === 'stored-hash',
  verifyPassword: mocks.verifyPassword,
}))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: mocks.set, delete: mocks.delete })),
  headers: vi.fn(async () => new Headers({ host: 'example.test', origin: 'https://example.test' })),
}))

import { loginAction } from '@/app/login/actions'

const form = () => {
  const value = new FormData()
  value.set('email', 'user@example.test')
  value.set('password', 'candidate')
  return value
}

describe('login credential timing', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset()
    mocks.verifyPassword.mockResolvedValue(false)
  })

  it.each([
    ['an unknown account', []],
    ['an inactive account', [{ id: 'user-1', is_active: 0, password: 'stored-hash' }]],
    ['a legacy plaintext account', [{ id: 'user-1', is_active: 1, password: 'legacy-password' }]],
  ])('runs one dummy password verification for %s', async (_name, rows) => {
    mocks.execute.mockResolvedValue({ rows })

    await expect(loginAction(form())).resolves.toMatchObject({ success: false, message: 'Credenciales incorrectas' })
    expect(mocks.verifyPassword).toHaveBeenCalledOnce()
    expect(mocks.verifyPassword).toHaveBeenCalledWith('candidate', expect.stringMatching(/^scrypt\$/))
    expect(mocks.verifyPassword.mock.calls[0][1]).not.toBe('stored-hash')
  })
})
