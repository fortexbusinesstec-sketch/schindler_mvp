import { beforeEach, describe, expect, it, vi } from 'vitest'

import { hashToken } from '@/lib/mobile/security/tokens'

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  set: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute } }))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: mocks.set, get: mocks.get, delete: mocks.delete })),
}))

import {
  WEB_SESSION_COOKIE,
  WEB_SESSION_MAX_AGE_SECONDS,
  createWebSession,
  readWebSession,
  revokeWebSession,
} from '@/lib/auth/web-session'

describe('web sessions', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset()
  })

  it('stores only the SHA-256 token hash and sends one hardened opaque cookie', async () => {
    mocks.execute.mockResolvedValue({ rows: [], rowsAffected: 1 })

    await createWebSession('admin-1')

    expect(mocks.set).toHaveBeenCalledOnce()
    const [name, token, options] = mocks.set.mock.calls[0]
    expect(name).toBe(WEB_SESSION_COOKIE)
    expect(token).toEqual(expect.any(String))
    expect(token).not.toContain('admin-1')
    expect(options).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
      maxAge: WEB_SESSION_MAX_AGE_SECONDS,
    })

    const insertion = mocks.execute.mock.calls[0][0]
    expect(insertion.sql).toContain('INSERT INTO web_sessions')
    expect(insertion.args).toContain(hashToken(token))
    expect(insertion.args).not.toContain(token)
  })

  it('does not authenticate an expired, revoked, or invented session token', async () => {
    mocks.get.mockReturnValue({ value: 'invented-token' })
    mocks.execute.mockResolvedValue({ rows: [] })

    await expect(readWebSession()).resolves.toBeNull()
    expect(mocks.execute).toHaveBeenCalledWith(expect.objectContaining({
      sql: expect.stringContaining('revoked_at IS NULL'),
      args: [hashToken('invented-token'), expect.any(String)],
    }))
  })

  it('resolves the active role from the database rather than browser cookies and touches the session', async () => {
    mocks.get.mockImplementation((name: string) => {
      if (name === WEB_SESSION_COOKIE) return { value: 'opaque-token' }
      if (name === 'user_role') return { value: 'ADMIN' }
      return undefined
    })
    mocks.execute
      .mockResolvedValueOnce({ rows: [{
        session_id: 'session-1',
        user_id: 'tech-1',
        full_name: 'Technician',
        email: 'tech@example.com',
        role: 'TECHNICIAN',
      }] })
      .mockResolvedValueOnce({ rowsAffected: 1 })

    await expect(readWebSession()).resolves.toMatchObject({ id: 'tech-1', role: 'TECHNICIAN' })
    expect(mocks.execute.mock.calls[1][0]).toMatchObject({
      sql: expect.stringContaining('UPDATE web_sessions'),
      args: [expect.any(String), 'session-1', expect.any(String)],
    })
  })

  it('rejects a session that is revoked between validation and its conditional touch', async () => {
    mocks.get.mockReturnValue({ value: 'opaque-token' })
    mocks.execute
      .mockResolvedValueOnce({ rows: [{
        session_id: 'session-1',
        user_id: 'tech-1',
        full_name: 'Technician',
        email: 'tech@example.com',
        role: 'TECHNICIAN',
      }] })
      .mockResolvedValueOnce({ rowsAffected: 0 })

    await expect(readWebSession()).resolves.toBeNull()
  })

  it('revokes the current persisted session before deleting its cookie', async () => {
    mocks.get.mockReturnValue({ value: 'opaque-token' })
    mocks.execute.mockResolvedValue({ rowsAffected: 1 })

    await revokeWebSession()

    expect(mocks.execute).toHaveBeenCalledWith(expect.objectContaining({
      sql: expect.stringContaining('SET revoked_at'),
      args: [expect.any(String), hashToken('opaque-token')],
    }))
    expect(mocks.delete).toHaveBeenCalledWith(WEB_SESSION_COOKIE)
  })
})
