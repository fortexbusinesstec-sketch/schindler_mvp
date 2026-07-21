import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  uploadFile: vi.fn(),
  requireWebSessionRequest: vi.fn(),
  requireTechnicianOrAdminForOrder: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ default: { execute: mocks.execute } }))
vi.mock('@/lib/r2', () => ({
  uploadFile: mocks.uploadFile,
  deleteFile: vi.fn(),
  generateFileKey: vi.fn(() => 'ot/WO-1/file.jpg'),
  getFileKeyFromUrl: vi.fn(),
}))
vi.mock('@/lib/auth/guards', () => ({
  requireWebSessionRequest: mocks.requireWebSessionRequest,
  requireTechnicianOrAdminForOrder: mocks.requireTechnicianOrAdminForOrder,
}))

import { POST } from '@/app/api/attachments/route'

const maxBytes = 10 * 1024 * 1024

function chunkedRequest(chunks: Uint8Array[], contentType = 'multipart/form-data; boundary=test-boundary') {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })
  return new Request('https://example.test/api/attachments', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: stream,
    duplex: 'half',
  } as RequestInit & { duplex: 'half' })
}

describe('attachment multipart body limits', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset()
    mocks.requireWebSessionRequest.mockResolvedValue({ ok: true, user: { id: 'tech-1', role: 'TECHNICIAN' } })
    mocks.requireTechnicianOrAdminForOrder.mockResolvedValue({ ok: true, user: { id: 'tech-1', role: 'TECHNICIAN' } })
    mocks.uploadFile.mockResolvedValue('https://files.test/photo.jpg')
    mocks.execute.mockResolvedValue({ rows: [] })
  })

  it('returns 413 for a chunked body over the limit before multipart parsing or mutation', async () => {
    const response = await POST(chunkedRequest([new Uint8Array(maxBytes), new Uint8Array(1)]))

    expect(response.status).toBe(413)
    expect(mocks.requireTechnicianOrAdminForOrder).not.toHaveBeenCalled()
    expect(mocks.uploadFile).not.toHaveBeenCalled()
    expect(mocks.execute).not.toHaveBeenCalled()
  })

  it('counts the aggregate size of multiple multipart chunks rather than trusting any individual part', async () => {
    const response = await POST(chunkedRequest([
      new Uint8Array(5 * 1024 * 1024),
      new Uint8Array(5 * 1024 * 1024),
      new Uint8Array(2),
    ]))

    expect(response.status).toBe(413)
    expect(mocks.uploadFile).not.toHaveBeenCalled()
  })

  it('parses and handles a bounded chunked multipart request normally', async () => {
    const form = new FormData()
    form.set('work_order_id', 'WO-1')
    form.set('category', 'GENERAL')
    form.set('file', new Blob(['small image'], { type: 'image/jpeg' }), 'photo.jpg')
    const encoded = new Request('https://example.test/api/attachments', { method: 'POST', body: form })
    const bytes = new Uint8Array(await encoded.arrayBuffer())
    const contentType = encoded.headers.get('content-type')!

    const response = await POST(chunkedRequest([bytes.slice(0, 20), bytes.slice(20)], contentType))

    expect(response.status).toBe(200)
    expect(mocks.requireTechnicianOrAdminForOrder).toHaveBeenCalledWith(expect.any(Request), 'WO-1', expect.any(Object))
    expect(mocks.uploadFile).toHaveBeenCalledOnce()
  })
})
