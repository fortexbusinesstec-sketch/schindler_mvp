import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ execute: vi.fn() }))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute } }))
vi.mock('next/server', () => ({ NextResponse: { json: (body: unknown) => body } }))

import { GET } from '@/app/api/create-users/route'

describe('test-user creation', () => {
  beforeEach(() => {
    mocks.execute.mockReset()
    mocks.execute.mockResolvedValue({ rows: [] })
  })

  it('persists scrypt hashes instead of plaintext passwords', async () => {
    await GET()

    const userInserts = mocks.execute.mock.calls
      .map(([statement]) => statement)
      .filter((statement) => statement.sql.includes('INSERT INTO users'))

    expect(userInserts).toHaveLength(2)
    for (const statement of userInserts) {
      expect(statement.args[5]).toMatch(/^scrypt\$/)
    }
  })
})
