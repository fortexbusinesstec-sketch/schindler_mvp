import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireMobileSession: vi.fn(),
  prepareUpload: vi.fn(),
  confirmUpload: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/mobile/http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mobile/http')>()),
  requireMobileSession: mocks.requireMobileSession,
}))
vi.mock('@/lib/mobile/uploads/upload-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mobile/uploads/upload-service')>()),
  prepareUpload: mocks.prepareUpload,
  confirmUpload: mocks.confirmUpload,
}))

import { MobileAuthError } from '@/lib/mobile/auth/auth-service'
import { POST as confirm } from '@/app/api/mobile/v1/uploads/confirm/route'
import { POST as prepare } from '@/app/api/mobile/v1/uploads/prepare/route'

beforeEach(() => {
  mocks.requireMobileSession.mockReset()
  mocks.prepareUpload.mockReset()
  mocks.confirmUpload.mockReset()
})

describe('mobile upload routes', () => {
  it('authenticates before reading a prepare body', async () => {
    mocks.requireMobileSession.mockRejectedValue(new MobileAuthError('UNAUTHORIZED', 'Unauthorized'))
    const body = new ReadableStream<Uint8Array>({ pull() { throw new Error('body must not be read') } })

    const response = await prepare(streamingRequest('/prepare', body))

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(mocks.prepareUpload).not.toHaveBeenCalled()
  })

  it('returns 201 only for a validated prepare declaration', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    mocks.prepareUpload.mockResolvedValue({
      upload_id: 'upload-1', method: 'PUT', upload_url: 'https://r2.example.test/put',
      required_headers: { 'Content-Type': 'image/png' }, expires_at: '2026-07-20T10:10:00.000Z',
    })

    const response = await prepare(jsonRequest('/prepare', {
      work_order_id: 'order-1', task_id: 'task-1', category: 'AFTER', kind: 'PHOTO', content_type: 'image/png', file_size: 100,
    }))

    expect(response.status).toBe(201)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(mocks.prepareUpload).toHaveBeenCalledWith(expect.objectContaining({ userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-1' }))
  })

  it('confirms only the server-side upload id and work order, never a client key or URL', async () => {
    mocks.requireMobileSession.mockResolvedValue({ userId: 'technician-1', deviceId: 'device-1', sessionId: 'session-1' })
    mocks.confirmUpload.mockResolvedValue({ upload_id: 'upload-1', kind: 'PHOTO', attachment_id: 'attachment-1' })

    const valid = await confirm(jsonRequest('/confirm', { work_order_id: 'order-1', upload_id: 'upload-1' }))
    expect(valid.status).toBe(200)
    expect(valid.headers.get('cache-control')).toBe('no-store')
    expect(mocks.confirmUpload).toHaveBeenCalledWith({ userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-1', uploadId: 'upload-1' })

    const invalid = await confirm(jsonRequest('/confirm', { work_order_id: 'order-1', upload_id: 'upload-1', r2_key: 'forged/object.png' }))
    expect(invalid.status).toBe(400)
    expect(mocks.confirmUpload).toHaveBeenCalledTimes(1)
  })
})

function jsonRequest(path: string, body: unknown): Request {
  return new Request(`https://example.test/api/mobile/v1/uploads${path}`, { method: 'POST', body: JSON.stringify(body) })
}

function streamingRequest(path: string, body: ReadableStream<Uint8Array>): Request {
  return new Request(`https://example.test/api/mobile/v1/uploads${path}`, {
    method: 'POST', body, duplex: 'half',
  } as unknown as RequestInit)
}
