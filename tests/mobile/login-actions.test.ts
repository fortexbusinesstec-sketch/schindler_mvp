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
}))

import { loginAction } from '@/app/login/actions'

describe('login action', () => {
  beforeEach(() => {
    mocks.execute.mockReset()
    mocks.set.mockReset()
  })

  it('authenticates only a migrated password and sets hardened cookies', async () => {
    mocks.execute.mockResolvedValue({
      rows: [{
        id: 'user-1',
        full_name: 'Admin',
        email: 'admin@example.com',
        role: 'ADMIN',
        password: await hashPassword('admin123'),
      }],
    })
    const formData = new FormData()
    formData.set('email', 'admin@example.com')
    formData.set('password', 'admin123')

    await expect(loginAction(formData)).resolves.toMatchObject({ success: true })
    expect(mocks.set).toHaveBeenCalledTimes(3)
    expect(mocks.set).toHaveBeenNthCalledWith(1, 'user_id', 'user-1', expect.objectContaining({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
      maxAge: 8 * 60 * 60,
    }))
  })

  it('rejects legacy plaintext passwords', async () => {
    mocks.execute.mockResolvedValue({
      rows: [{
        id: 'user-1',
        full_name: 'Admin',
        email: 'admin@example.com',
        role: 'ADMIN',
        password: 'admin123',
      }],
    })
    const formData = new FormData()
    formData.set('email', 'admin@example.com')
    formData.set('password', 'admin123')

    await expect(loginAction(formData)).resolves.toMatchObject({ success: false })
    expect(mocks.set).not.toHaveBeenCalled()
  })
})
