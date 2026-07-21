import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ execute: vi.fn() }))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute } }))

import {
  requireAdminRequest,
  requireTechnicianOrAdminForOrder,
} from '@/lib/auth/guards'
import { GET as initDatabase } from '@/app/api/init-db/route'
import { GET as syncDatabase } from '@/app/api/sync-db/route'
import { GET as seedAll } from '@/app/api/seed-all/route'
import { DELETE as cleanDatabase } from '@/app/api/clean-db/route'
import { GET as testUsers } from '@/app/api/test-users/route'
import { GET as seedDatabase } from '@/app/api/seed-db/route'
import { GET as testDatabase } from '@/app/api/test-db/route'
import { POST as seedDemoWorkOrders } from '@/app/api/work-orders/seed-demo/route'

function request(method: string, cookie = 'schindler_session=opaque-token', headers: Record<string, string> = {}) {
  return new Request('https://schindler.test/api/work-orders/WO-1', {
    method,
    headers: {
      cookie,
      host: 'schindler.test',
      ...(method !== 'GET' ? { origin: 'https://schindler.test' } : {}),
      ...headers,
    },
  })
}

describe('administrative guards', () => {
  beforeEach(() => mocks.execute.mockReset())

  it('rejects a technician before an administrative work-order mutation', async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [{
      session_id: 'session-1', user_id: 'tech-1', full_name: 'Tech', email: 'tech@example.com', role: 'TECHNICIAN',
    }] })
    mocks.execute.mockResolvedValueOnce({ rowsAffected: 1 })

    const result = await requireAdminRequest(request('POST'))

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.response.status).toBe(403)
  })

  it('allows a technician to access only attachments for their assigned work order', async () => {
    mocks.execute
      .mockResolvedValueOnce({ rows: [{
        session_id: 'session-1', user_id: 'tech-1', full_name: 'Tech', email: 'tech@example.com', role: 'TECHNICIAN',
      }] })
      .mockResolvedValueOnce({ rowsAffected: 1 })
      .mockResolvedValueOnce({ rows: [{ assigned_technician_id: 'tech-1' }] })

    const result = await requireTechnicianOrAdminForOrder(request('GET'), 'WO-1')

    expect(result).toMatchObject({ ok: true, user: { id: 'tech-1', role: 'TECHNICIAN' } })
  })

  it('rejects a technician trying to access another technician’s work-order attachment', async () => {
    mocks.execute
      .mockResolvedValueOnce({ rows: [{
        session_id: 'session-1', user_id: 'tech-1', full_name: 'Tech', email: 'tech@example.com', role: 'TECHNICIAN',
      }] })
      .mockResolvedValueOnce({ rowsAffected: 1 })
      .mockResolvedValueOnce({ rows: [] })

    const result = await requireTechnicianOrAdminForOrder(request('GET'), 'WO-other')

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.response.status).toBe(403)
  })

  it('rejects cross-origin cookie-authenticated mutations before they reach a database mutation', async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [{
      session_id: 'session-1', user_id: 'admin-1', full_name: 'Admin', email: 'admin@example.com', role: 'ADMIN',
    }] })
    mocks.execute.mockResolvedValueOnce({ rowsAffected: 1 })

    const result = await requireAdminRequest(request('POST', 'schindler_session=opaque-token', {
      origin: 'https://attacker.test',
    }))

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.response.status).toBe(403)
  })

  it('returns 404 for every maintenance route in production before loading database logic', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    try {
      const productionRequest = new Request('https://schindler.test/api/maintenance', { headers: { host: 'schindler.test' } })
      const responses = await Promise.all([
        initDatabase(productionRequest),
        syncDatabase(productionRequest),
        seedAll(productionRequest),
        cleanDatabase(new Request(productionRequest, { method: 'DELETE' })),
        testUsers(productionRequest),
        seedDatabase(productionRequest),
        testDatabase(productionRequest),
        seedDemoWorkOrders(new Request(productionRequest, { method: 'POST' })),
      ])

      expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404, 404, 404, 404, 404])
      expect(mocks.execute).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
