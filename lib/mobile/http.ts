import { MobileAuthError, type MobileSession, type SessionRepository } from '@/lib/mobile/auth/auth-service'
import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'
import { hashToken } from '@/lib/mobile/security/tokens'

export class MobileRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MobileRequestError'
  }
}

export type MobileSessionContext = {
  sessionId: string
  userId: string
  deviceId: string | null
}

export async function requireMobileSession(
  request: Request,
  repository: SessionRepository = new SqlSessionRepository(),
): Promise<MobileSessionContext> {
  const token = bearerToken(request.headers.get('authorization'))
  const now = new Date().toISOString()
  const session = await repository.findActiveSessionByTokenHash(hashToken(token), now)
  if (!session || session.kind !== 'access') {
    throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
  }

  if (!(await repository.touchSession(session.id, now))) {
    throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
  }
  return sessionContext(session)
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw new MobileRequestError('Invalid JSON body')
  }
}

export function mobileErrorResponse(error: unknown): Response {
  if (error instanceof MobileRequestError) {
    return errorResponse('INVALID_REQUEST', error.message, 400)
  }
  if (error instanceof MobileAuthError) {
    const status = error.code === 'FORBIDDEN' ? 403 : 401
    return errorResponse(error.code, error.message, status)
  }
  return errorResponse('INTERNAL_ERROR', 'Unexpected server error', 500)
}

export function requireRefreshToken(input: unknown): string {
  if (!isRecord(input) || typeof input.refresh_token !== 'string' || !input.refresh_token) {
    throw new MobileRequestError('refresh_token is required')
  }
  return input.refresh_token
}

function bearerToken(header: string | null): string {
  const match = /^Bearer ([^\s]+)$/.exec(header ?? '')
  if (!match) throw new MobileAuthError('UNAUTHORIZED', 'Unauthorized')
  return match[1]
}

function sessionContext(session: MobileSession): MobileSessionContext {
  return { sessionId: session.id, userId: session.userId, deviceId: session.deviceId }
}

function errorResponse(code: string, message: string, status: number): Response {
  return Response.json({ error: { code, message } }, { status })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
