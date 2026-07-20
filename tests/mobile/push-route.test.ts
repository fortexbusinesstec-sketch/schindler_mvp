import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireMobileSession: vi.fn(),
  pushMutations: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/mobile/http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mobile/http')>()),
  requireMobileSession: mocks.requireMobileSession,
}))
vi.mock('@/lib/mobile/sync/push-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mobile/sync/push-service')>()),
  pushMutations: mocks.pushMutations,
}))

import { MobileAuthError } from '@/lib/mobile/auth/auth-service'
import { POST } from '@/app/api/mobile/v1/sync/push/route'
import { MobileSyncBusyError } from '@/lib/mobile/sync/push-service'

const validMutation = {
  mutation_id: '00000000-0000-4000-8000-000000000001',
  work_order_id: 'order-1',
  base_revision: 1,
  type: 'START_ORDER',
  occurred_at: '2026-07-20T10:00:00.000Z',
  payload: { latitude: 1, longitude: 2 },
}

beforeEach(() => {
  mocks.requireMobileSession.mockReset()
  mocks.pushMutations.mockReset()
})

describe('mobile push route', () => {
  it('authenticates before consuming the body', async () => {
    mocks.requireMobileSession.mockRejectedValue(new MobileAuthError('UNAUTHORIZED', 'Unauthorized'))
    const body = new ReadableStream<Uint8Array>({
      pull() { throw new Error('body must not be read') },
    })

    const response = await POST(streamingRequest(body))

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(mocks.pushMutations).not.toHaveBeenCalled()
  })

  it('rejects a chunked body over 1 MiB before invoking the service', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024 + 1))
        controller.close()
      },
    })

    const response = await POST(streamingRequest(body))

    expect(response.status).toBe(400)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(mocks.pushMutations).not.toHaveBeenCalled()
  })

  it('returns 400 for an invalid envelope and 200 with ordered service results for a valid batch', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    const invalid = await POST(new Request('https://example.test/api/mobile/v1/sync/push', {
      method: 'POST', body: JSON.stringify({ mutations: Array.from({ length: 101 }, () => validMutation) }),
    }))
    expect(invalid.status).toBe(400)

    mocks.pushMutations.mockResolvedValue([{ mutation_id: validMutation.mutation_id, status: 'rejected', server_revision: 1 }])
    const valid = await POST(new Request('https://example.test/api/mobile/v1/sync/push', {
      method: 'POST', body: JSON.stringify({ mutations: [validMutation] }),
    }))
    expect(valid.status).toBe(200)
    expect(valid.headers.get('cache-control')).toBe('no-store')
    await expect(valid.json()).resolves.toEqual({ mutations: [{ mutation_id: validMutation.mutation_id, status: 'rejected', server_revision: 1 }] })
  })

  it('returns the safe no-store 500 envelope for unexpected service failures', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    mocks.pushMutations.mockRejectedValue(new Error('database details'))

    const response = await POST(new Request('https://example.test/api/mobile/v1/sync/push', {
      method: 'POST', body: JSON.stringify({ mutations: [validMutation] }),
    }))

    expect(response.status).toBe(500)
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(response.json()).resolves.toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } })
  })

  it('maps a bounded synchronization lease wait to a retryable 503 response', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    mocks.pushMutations.mockRejectedValue(new MobileSyncBusyError())

    const response = await POST(new Request('https://example.test/api/mobile/v1/sync/push', {
      method: 'POST', body: JSON.stringify({ mutations: [validMutation] }),
    }))

    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('1')
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(response.json()).resolves.toEqual({ error: { code: 'SYNC_BUSY', message: 'Synchronization is busy; retry shortly' } })
  })
})

function streamingRequest(body: ReadableStream<Uint8Array>): Request {
  return new Request('https://example.test/api/mobile/v1/sync/push', {
    method: 'POST', body, duplex: 'half',
  } as unknown as RequestInit)
}
