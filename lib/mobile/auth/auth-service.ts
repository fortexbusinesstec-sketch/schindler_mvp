import { verifyPassword } from '@/lib/mobile/security/passwords'
import { generateOpaqueToken, hashToken } from '@/lib/mobile/security/tokens'

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000

export type MobileSessionKind = 'access' | 'refresh'

export interface TechnicianUser {
  id: string
  fullName: string
  email: string
  role: string
  passwordHash: string | null
  isActive: boolean
}

export interface MobileSession {
  id: string
  familyId: string
  kind: MobileSessionKind
  tokenHash: string
  userId: string
  deviceId: string | null
  expiresAt: string
  revokedAt: string | null
}

export interface CreateSessionPairInput {
  familyId: string
  userId: string
  deviceId: string | null
  accessTokenHash: string
  accessExpiresAt: string
  refreshTokenHash: string
  refreshExpiresAt: string
}

export interface RotateSessionPairInput extends CreateSessionPairInput {
  previousFamilyId: string
  revokedAt: string
}

export interface SessionRepository {
  findUserByEmail(email: string): Promise<TechnicianUser | null>
  findUserById(userId: string): Promise<TechnicianUser | null>
  createSessionPair(input: CreateSessionPairInput): Promise<void>
  findActiveSessionByTokenHash(tokenHash: string, now: string): Promise<MobileSession | null>
  rotateSessionPair(input: RotateSessionPairInput): Promise<boolean>
  revokeSessionPair(familyId: string, revokedAt: string): Promise<void>
  touchSession(sessionId: string, usedAt: string): Promise<boolean>
}

export interface AuthTokens {
  access_token: string
  refresh_token: string
  access_expires_at: string
  refresh_expires_at: string
  technician: { id: string; full_name: string; email: string }
}

export type MobileAuthErrorCode = 'INVALID_CREDENTIALS' | 'FORBIDDEN' | 'UNAUTHORIZED'

export class MobileAuthError extends Error {
  constructor(
    public readonly code: MobileAuthErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'MobileAuthError'
  }
}

type LoginInput = { email: string; password: string; deviceId: string | null }
type Clock = () => Date

export class AuthService {
  constructor(
    private readonly repository: SessionRepository,
    private readonly dependencies: { now?: Clock } = {},
  ) {}

  async login(input: LoginInput): Promise<AuthTokens> {
    const user = await this.repository.findUserByEmail(input.email)
    if (!user || !user.isActive || !(await verifyPassword(input.password, user.passwordHash))) {
      throw invalidCredentials()
    }

    if (user.role !== 'TECHNICIAN') {
      throw new MobileAuthError('FORBIDDEN', 'Technician access is required')
    }

    return this.issueSessionPair(user, input.deviceId)
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const now = this.now()
    const session = await this.repository.findActiveSessionByTokenHash(hashToken(refreshToken), now.toISOString())
    if (!session || session.kind !== 'refresh') {
      throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
    }

    const user = await this.repository.findUserById(session.userId)
    if (!user || !user.isActive || user.role !== 'TECHNICIAN') {
      throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
    }

    const tokens = this.newTokens(user, session.deviceId, now)
    const rotated = await this.repository.rotateSessionPair({
      previousFamilyId: session.familyId,
      revokedAt: now.toISOString(),
      ...tokens.persistence,
    })
    if (!rotated) {
      throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
    }

    return tokens.response
  }

  async logout(session: Pick<MobileSession, 'id' | 'familyId'>): Promise<void> {
    await this.repository.revokeSessionPair(session.familyId, this.now().toISOString())
  }

  private async issueSessionPair(user: TechnicianUser, deviceId: string | null): Promise<AuthTokens> {
    const tokens = this.newTokens(user, deviceId, this.now())
    await this.repository.createSessionPair(tokens.persistence)
    return tokens.response
  }

  private newTokens(user: TechnicianUser, deviceId: string | null, issuedAt: Date): {
    persistence: CreateSessionPairInput
    response: AuthTokens
  } {
    const accessToken = generateOpaqueToken()
    const refreshToken = generateOpaqueToken()
    const familyId = generateOpaqueToken()
    const accessExpiresAt = new Date(issuedAt.getTime() + ACCESS_TOKEN_TTL_MS).toISOString()
    const refreshExpiresAt = new Date(issuedAt.getTime() + REFRESH_TOKEN_TTL_MS).toISOString()

    return {
      persistence: {
        familyId,
        userId: user.id,
        deviceId,
        accessTokenHash: hashToken(accessToken),
        accessExpiresAt,
        refreshTokenHash: hashToken(refreshToken),
        refreshExpiresAt,
      },
      response: {
        access_token: accessToken,
        refresh_token: refreshToken,
        access_expires_at: accessExpiresAt,
        refresh_expires_at: refreshExpiresAt,
        technician: { id: user.id, full_name: user.fullName, email: user.email },
      },
    }
  }

  private now(): Date {
    return this.dependencies.now?.() ?? new Date()
  }
}

function invalidCredentials(): MobileAuthError {
  return new MobileAuthError('INVALID_CREDENTIALS', 'Invalid credentials')
}
