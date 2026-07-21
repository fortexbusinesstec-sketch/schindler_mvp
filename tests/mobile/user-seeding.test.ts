import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ execute: vi.fn() }))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute } }))
vi.mock('next/server', () => ({ NextResponse: { json: (body: unknown) => body } }))
vi.mock('@/lib/auth/guards', () => ({
  requireAdminRequest: vi.fn(async () => ({ ok: true, user: { id: 'admin-1', role: 'ADMIN' } })),
}))

import { GET } from '@/app/api/create-users/route'

describe('test-user creation', () => {
  beforeEach(() => {
    vi.stubEnv('ALLOW_MAINTENANCE_ROUTES', 'true')
    mocks.execute.mockReset()
    mocks.execute.mockResolvedValue({ rows: [] })
  })

  afterEach(() => vi.unstubAllEnvs())

  it('persists scrypt hashes instead of plaintext passwords', async () => {
    await GET(new Request('https://example.test/api/create-users'))

    const userInserts = mocks.execute.mock.calls
      .map(([statement]) => statement)
      .filter((statement) => statement.sql.includes('INSERT INTO users'))

    expect(userInserts).toHaveLength(2)
    for (const statement of userInserts) {
      expect(statement.args[5]).toMatch(/^scrypt\$/)
    }
  })
})
