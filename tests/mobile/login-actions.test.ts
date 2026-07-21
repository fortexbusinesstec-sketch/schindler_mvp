import { beforeEach, describe, expect, it, vi } from 'vitest'

import { hashPassword } from '@/lib/mobile/security/passwords'

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: { execute: mocks.execute },
}))

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: mocks.set, delete: mocks.delete })),
  headers: vi.fn(async () => new Headers({ host: 'example.test', origin: 'https://example.test' })),
}))

import { loginAction } from '@/app/login/actions'

describe('login action', () => {
  beforeEach(() => {
    mocks.execute.mockReset()
    mocks.set.mockReset()
  })

  it('authenticates only a migrated password and sets one hardened opaque session cookie', async () => {
    mocks.execute.mockResolvedValue({
      rows: [{
        id: 'user-1',
        full_name: 'Admin',
        email: 'admin@example.com',
        role: 'ADMIN',
        password: await hashPassword('admin123'),
        is_active: 1,
      }],
    })
    const formData = new FormData()
    formData.set('email', 'admin@example.com')
    formData.set('password', 'admin123')

    await expect(loginAction(formData)).resolves.toMatchObject({ success: true })
    expect(mocks.set).toHaveBeenCalledOnce()
    expect(mocks.set).toHaveBeenNthCalledWith(1, 'schindler_session', expect.any(String), expect.objectContaining({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
      maxAge: 8 * 60 * 60,
    }))
    expect(mocks.delete).toHaveBeenCalledWith('user_id')
    expect(mocks.delete).toHaveBeenCalledWith('user_role')
    expect(mocks.delete).toHaveBeenCalledWith('user_name')
  })

  it('rejects legacy plaintext passwords', async () => {
    mocks.execute.mockResolvedValue({
      rows: [{
        id: 'user-1',
        full_name: 'Admin',
        email: 'admin@example.com',
        role: 'ADMIN',
        password: 'admin123',
        is_active: 1,
      }],
    })
    const formData = new FormData()
    formData.set('email', 'admin@example.com')
    formData.set('password', 'admin123')

    await expect(loginAction(formData)).resolves.toMatchObject({ success: false })
    expect(mocks.set).not.toHaveBeenCalled()
  })
})
