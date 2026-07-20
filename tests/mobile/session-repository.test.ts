import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'

let client: Client | undefined
let directory: string | undefined

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('SqlSessionRepository', () => {
  it('allows only one concurrent rotation and leaves no partial session pairs', async () => {
    directory = await mkdtemp(join(tmpdir(), 'schindler-mobile-auth-'))
    client = createClient({ url: `file:${join(directory, 'sessions.db')}` })
    await client.execute(`CREATE TABLE mobile_sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      device_id TEXT,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      last_used_at TEXT
    )`)
    await client.batch([
      {
        sql: 'INSERT INTO mobile_sessions (id, token_hash, user_id, device_id, expires_at) VALUES (?, ?, ?, ?, ?)',
        args: ['access:old', 'old-access-hash', 'tech-1', 'iphone-15', '2026-07-20T12:15:00.000Z'],
      },
      {
        sql: 'INSERT INTO mobile_sessions (id, token_hash, user_id, device_id, expires_at) VALUES (?, ?, ?, ?, ?)',
        args: ['refresh:old', 'old-refresh-hash', 'tech-1', 'iphone-15', '2026-08-19T12:00:00.000Z'],
      },
    ], 'write')
    const repository = new SqlSessionRepository(client)

    const results = await Promise.allSettled([
      repository.rotateSessionPair(rotation('new-a')),
      repository.rotateSessionPair(rotation('new-b')),
    ])
    const rows = (await client.execute('SELECT id, revoked_at FROM mobile_sessions ORDER BY id')).rows

    expect(results.filter((result) => result.status === 'fulfilled' && result.value === true)).toHaveLength(1)
    expect(results.filter((result) => result.status === 'fulfilled' && result.value === false)).toHaveLength(1)
    expect(rows.filter((row) => row.id === 'access:old' || row.id === 'refresh:old').every((row) => row.revoked_at !== null)).toBe(true)
    const activeRows = rows.filter((row) => row.revoked_at === null)
    expect(activeRows).toHaveLength(2)
    expect(activeRows.map((row) => row.id)).toEqual(expect.arrayContaining([
      expect.stringMatching(/^access:new-[ab]$/),
      expect.stringMatching(/^refresh:new-[ab]$/),
    ]))
  })
})

function rotation(familyId: string) {
  return {
    previousFamilyId: 'old',
    familyId,
    userId: 'tech-1',
    deviceId: 'iphone-15',
    accessTokenHash: `${familyId}-access-hash`,
    accessExpiresAt: '2026-07-20T12:15:00.000Z',
    refreshTokenHash: `${familyId}-refresh-hash`,
    refreshExpiresAt: '2026-08-19T12:00:00.000Z',
    revokedAt: '2026-07-20T12:00:00.000Z',
  }
}
