import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/mobile/auth/session-repository', () => ({
  SqlSessionRepository: class {},
}))

import { AuthService, MobileAuthError, type MobileSession, type SessionRepository, type TechnicianUser } from '@/lib/mobile/auth/auth-service'
import { requireMobileSession } from '@/lib/mobile/http'
import { hashPassword } from '@/lib/mobile/security/passwords'
import { hashToken } from '@/lib/mobile/security/tokens'

class FakeSessionRepository implements SessionRepository {
  users: TechnicianUser[] = []
  sessions: MobileSession[] = []
  touchSucceeds = true

  async findUserByEmail(email: string): Promise<TechnicianUser | null> {
    return this.users.find((user) => user.email === email) ?? null
  }

  async findUserById(userId: string): Promise<TechnicianUser | null> {
    return this.users.find((user) => user.id === userId) ?? null
  }

  async touchSession(): Promise<boolean> {
    return this.touchSucceeds
  }

  async createSessionPair(input: Parameters<SessionRepository['createSessionPair']>[0]): Promise<void> {
    this.sessions.push(
      {
        id: `access:${input.familyId}`,
        familyId: input.familyId,
        kind: 'access',
        tokenHash: input.accessTokenHash,
        userId: input.userId,
        deviceId: input.deviceId,
        expiresAt: input.accessExpiresAt,
        revokedAt: null,
      },
      {
        id: `refresh:${input.familyId}`,
        familyId: input.familyId,
        kind: 'refresh',
        tokenHash: input.refreshTokenHash,
        userId: input.userId,
        deviceId: input.deviceId,
        expiresAt: input.refreshExpiresAt,
        revokedAt: null,
      },
    )
  }

  async findActiveSessionByTokenHash(tokenHash: string, now: string): Promise<MobileSession | null> {
    return this.sessions.find((session) => (
      session.tokenHash === tokenHash &&
      session.revokedAt === null &&
      session.expiresAt > now
    )) ?? null
  }

  async rotateSessionPair(input: Parameters<SessionRepository['rotateSessionPair']>[0]): Promise<boolean> {
    const current = this.sessions.filter((session) => session.familyId === input.previousFamilyId && session.revokedAt === null)
    if (current.length !== 2) return false

    for (const session of current) session.revokedAt = input.revokedAt
    await this.createSessionPair(input)
    return true
  }

  async revokeSessionPair(familyId: string, revokedAt: string): Promise<void> {
    for (const session of this.sessions.filter((session) => session.familyId === familyId)) {
      session.revokedAt = revokedAt
    }
  }
}

const now = new Date('2026-07-20T12:00:00.000Z')
const technician = async (): Promise<TechnicianUser> => ({
  id: 'tech-1',
  fullName: 'Ada Technician',
  email: 'ada@example.com',
  role: 'TECHNICIAN',
  passwordHash: await hashPassword('correct-password'),
  isActive: true,
})

describe('AuthService', () => {
  let repository: FakeSessionRepository
  let service: AuthService

  beforeEach(() => {
    repository = new FakeSessionRepository()
    service = new AuthService(repository, { now: () => new Date(now) })
  })

  it('returns access and refresh tokens plus the technician profile for an active technician with a valid password', async () => {
    repository.users = [await technician()]

    const result = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })

    expect(result).toMatchObject({
      access_token: expect.any(String),
      refresh_token: expect.any(String),
      access_expires_at: '2026-07-20T12:15:00.000Z',
      refresh_expires_at: '2026-08-19T12:00:00.000Z',
      technician: { id: 'tech-1', full_name: 'Ada Technician', email: 'ada@example.com' },
    })
    expect(result.access_token).not.toBe(result.refresh_token)
    expect(repository.sessions).toHaveLength(2)
    expect(repository.sessions.map((session) => session.tokenHash)).toEqual([
      hashToken(result.access_token),
      hashToken(result.refresh_token),
    ])
    expect(repository.sessions.map((session) => session.tokenHash)).not.toContain(result.access_token)
    expect(repository.sessions.map((session) => session.tokenHash)).not.toContain(result.refresh_token)
  })

  it('rejects an administrator with FORBIDDEN', async () => {
    repository.users = [{ ...(await technician()), role: 'ADMIN' }]

    await expect(service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: null }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' } satisfies Partial<MobileAuthError>)
  })

  it('uses the same INVALID_CREDENTIALS error for inactive users and invalid credentials', async () => {
    repository.users = [{ ...(await technician()), isActive: false }]

    const inactive = service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: null })
    const unknown = service.login({ email: 'missing@example.com', password: 'wrong-password', deviceId: null })

    await expect(inactive).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' })
    await expect(unknown).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' })
  })

  it('rotates both tokens and revokes the previous token hashes on refresh', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    const previousHashes = repository.sessions.map((session) => session.tokenHash)

    const refreshed = await service.refresh(login.refresh_token)

    expect(refreshed.access_token).not.toBe(login.access_token)
    expect(refreshed.refresh_token).not.toBe(login.refresh_token)
    expect(repository.sessions).toHaveLength(4)
    expect(repository.sessions.filter((session) => previousHashes.includes(session.tokenHash)).every((session) => session.revokedAt !== null)).toBe(true)
    expect(repository.sessions.filter((session) => !previousHashes.includes(session.tokenHash)).map((session) => session.tokenHash)).toEqual([
      hashToken(refreshed.access_token),
      hashToken(refreshed.refresh_token),
    ])
  })

  it('revokes the current session pair on logout', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    const accessSession = await repository.findActiveSessionByTokenHash(hashToken(login.access_token), now.toISOString())

    await service.logout(accessSession!)

    expect(repository.sessions.every((session) => session.revokedAt !== null)).toBe(true)
  })

  it('allows at most one concurrent refresh of the same token', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })

    const results = await Promise.allSettled([
      service.refresh(login.refresh_token),
      service.refresh(login.refresh_token),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
  })

  it('requires an Authorization Bearer access token and rejects Cookie, Basic, and refresh tokens', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    makeAccessSessionCurrent(repository)

    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Cookie: `access_token=${login.access_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Basic ${login.access_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Bearer ${login.refresh_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('rejects revoked and expired access sessions', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    const access = repository.sessions.find((session) => session.kind === 'access')!

    access.revokedAt = now.toISOString()
    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Bearer ${login.access_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

    access.revokedAt = null
    access.expiresAt = now.toISOString()
    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Bearer ${login.access_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('rejects a session when its conditional last-used update loses a revocation race', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    makeAccessSessionCurrent(repository)
    repository.touchSucceeds = false

    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Bearer ${login.access_token}` },
    }), repository)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('returns the session context for a currently valid Bearer access token', async () => {
    repository.users = [await technician()]
    const login = await service.login({ email: 'ada@example.com', password: 'correct-password', deviceId: 'iphone-15' })
    makeAccessSessionCurrent(repository)

    await expect(requireMobileSession(new Request('https://example.test', {
      headers: { Authorization: `Bearer ${login.access_token}` },
    }), repository)).resolves.toMatchObject({ userId: 'tech-1', deviceId: 'iphone-15' })
  })
})

function makeAccessSessionCurrent(repository: FakeSessionRepository): void {
  repository.sessions.find((session) => session.kind === 'access')!.expiresAt = new Date(Date.now() + 60_000).toISOString()
}
