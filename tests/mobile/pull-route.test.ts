import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireMobileSession: vi.fn(),
  pullChanges: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/mobile/http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mobile/http')>()),
  requireMobileSession: mocks.requireMobileSession,
}))
vi.mock('@/lib/mobile/sync/pull-service', () => ({ pullChanges: mocks.pullChanges }))

import { MobileAuthError } from '@/lib/mobile/auth/auth-service'
import { GET } from '@/app/api/mobile/v1/sync/pull/route'

describe('mobile pull route', () => {
  beforeEach(() => {
    mocks.requireMobileSession.mockReset()
    mocks.pullChanges.mockReset()
  })

  it('authenticates before validating and then pulls with the authenticated technician', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', sessionId: 'access:1', deviceId: null })
    mocks.pullChanges.mockResolvedValue({
      cursor: 4,
      server_time: '2026-07-20T12:00:00.000Z',
      work_orders: [],
      deleted_work_order_ids: [],
    })

    const response = await GET(new Request('https://example.test/api/mobile/v1/sync/pull?cursor=4', {
      headers: { Authorization: 'Bearer access-token' },
    }))

    expect(mocks.pullChanges).toHaveBeenCalledWith({ userId: 'technician-1', cursor: 4 })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(response.json()).resolves.toMatchObject({ cursor: 4, work_orders: [] })
  })

  it('returns 401 without validating the cursor when the Bearer session is invalid', async () => {
    mocks.requireMobileSession.mockRejectedValue(new MobileAuthError('UNAUTHORIZED', 'Unauthorized'))

    const response = await GET(new Request('https://example.test/api/mobile/v1/sync/pull?cursor=-1'))

    expect(mocks.pullChanges).not.toHaveBeenCalled()
    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('returns 400 for an invalid cursor and a safe 500 for unexpected pull failures', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', sessionId: 'access:1', deviceId: null })

    const invalid = await GET(new Request('https://example.test/api/mobile/v1/sync/pull?cursor=-1'))
    expect(invalid.status).toBe(400)

    mocks.pullChanges.mockRejectedValueOnce(new Error('database details must not leak'))
    const failure = await GET(new Request('https://example.test/api/mobile/v1/sync/pull?cursor=0'))
    expect(failure.status).toBe(500)
    await expect(failure.json()).resolves.toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' },
    })
    expect(failure.headers.get('cache-control')).toBe('no-store')
  })
})
