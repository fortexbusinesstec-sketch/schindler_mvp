import type { Client, InStatement } from '@libsql/client'

import { db } from '@/lib/db'
import type {
  CreateSessionPairInput,
  MobileSession,
  MobileSessionKind,
  RotateSessionPairInput,
  SessionRepository,
  TechnicianUser,
} from '@/lib/mobile/auth/auth-service'

const accessSessionId = (familyId: string) => `access:${familyId}`
const refreshSessionId = (familyId: string) => `refresh:${familyId}`
const rotationQueues = new WeakMap<Client, Promise<void>>()

export class SqlSessionRepository implements SessionRepository {
  constructor(private readonly client: Client = db) {}

  async findUserByEmail(email: string): Promise<TechnicianUser | null> {
    const result = await this.client.execute({
      sql: `SELECT id, full_name, email, role, password, is_active
            FROM users
            WHERE email = ?
            LIMIT 1`,
      args: [email],
    })
    return result.rows[0] ? toUser(result.rows[0]) : null
  }

  async findUserById(userId: string): Promise<TechnicianUser | null> {
    const result = await this.client.execute({
      sql: `SELECT id, full_name, email, role, password, is_active
            FROM users
            WHERE id = ?
            LIMIT 1`,
      args: [userId],
    })
    return result.rows[0] ? toUser(result.rows[0]) : null
  }

  async createSessionPair(input: CreateSessionPairInput): Promise<void> {
    await this.client.batch(sessionPairStatements(input), 'write')
  }

  async findActiveSessionByTokenHash(tokenHash: string, now: string): Promise<MobileSession | null> {
    const result = await this.client.execute({
      sql: `SELECT mobile_sessions.id, mobile_sessions.token_hash, mobile_sessions.user_id,
                   mobile_sessions.device_id, mobile_sessions.expires_at, mobile_sessions.revoked_at
            FROM mobile_sessions
            JOIN users ON users.id = mobile_sessions.user_id
            WHERE mobile_sessions.token_hash = ?
              AND mobile_sessions.revoked_at IS NULL
              AND mobile_sessions.expires_at > ?
              AND users.is_active = 1
              AND users.role = 'TECHNICIAN'
            LIMIT 1`,
      args: [tokenHash, now],
    })
    return result.rows[0] ? toSession(result.rows[0]) : null
  }

  async rotateSessionPair(input: RotateSessionPairInput): Promise<boolean> {
    return serializeClientRotation(this.client, () => this.rotateSessionPairAtomically(input))
  }

  private async rotateSessionPairAtomically(input: RotateSessionPairInput): Promise<boolean> {
    const transaction = await this.client.transaction('write')
    try {
      const revocation = await transaction.execute({
        sql: `UPDATE mobile_sessions
              SET revoked_at = ?
              WHERE id IN (?, ?)
                AND revoked_at IS NULL`,
        args: [input.revokedAt, accessSessionId(input.previousFamilyId), refreshSessionId(input.previousFamilyId)],
      })
      if (revocation.rowsAffected !== 2) {
        await transaction.rollback()
        return false
      }

      for (const statement of sessionPairStatements(input)) {
        await transaction.execute(statement)
      }
      await transaction.commit()
      return true
    } catch (error) {
      if (!transaction.closed) await transaction.rollback()
      throw error
    } finally {
      if (!transaction.closed) transaction.close()
    }
  }

  async revokeSessionPair(familyId: string, revokedAt: string): Promise<void> {
    await this.client.execute({
      sql: `UPDATE mobile_sessions
            SET revoked_at = ?
            WHERE id IN (?, ?)
              AND revoked_at IS NULL`,
      args: [revokedAt, accessSessionId(familyId), refreshSessionId(familyId)],
    })
  }

  async touchSession(sessionId: string, usedAt: string): Promise<boolean> {
    const result = await this.client.execute({
      sql: `UPDATE mobile_sessions
            SET last_used_at = ?
            WHERE id = ?
              AND revoked_at IS NULL
              AND expires_at > ?`,
      args: [usedAt, sessionId, usedAt],
    })
    return result.rowsAffected === 1
  }
}

async function serializeClientRotation<T>(client: Client, operation: () => Promise<T>): Promise<T> {
  const previous = rotationQueues.get(client) ?? Promise.resolve()
  let releaseCurrent: () => void
  const current = new Promise<void>((resolve) => {
    releaseCurrent = resolve
  })
  rotationQueues.set(client, current)

  await previous
  try {
    return await operation()
  } finally {
    releaseCurrent!()
    if (rotationQueues.get(client) === current) rotationQueues.delete(client)
  }
}

function sessionPairStatements(input: CreateSessionPairInput): InStatement[] {
  return [
    {
      sql: `INSERT INTO mobile_sessions (id, token_hash, user_id, device_id, expires_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [accessSessionId(input.familyId), input.accessTokenHash, input.userId, input.deviceId, input.accessExpiresAt],
    },
    {
      sql: `INSERT INTO mobile_sessions (id, token_hash, user_id, device_id, expires_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [refreshSessionId(input.familyId), input.refreshTokenHash, input.userId, input.deviceId, input.refreshExpiresAt],
    },
  ]
}

function toUser(row: Record<string, unknown>): TechnicianUser {
  return {
    id: requiredString(row.id, 'users.id'),
    fullName: requiredString(row.full_name, 'users.full_name'),
    email: requiredString(row.email, 'users.email'),
    role: requiredString(row.role, 'users.role'),
    passwordHash: typeof row.password === 'string' ? row.password : null,
    isActive: row.is_active === 1 || row.is_active === '1' || row.is_active === true,
  }
}

function toSession(row: Record<string, unknown>): MobileSession {
  const id = requiredString(row.id, 'mobile_sessions.id')
  const kind = kindForSessionId(id)
  if (!kind) throw new Error('Invalid mobile session identifier')

  return {
    id,
    familyId: id.slice(`${kind}:`.length),
    kind,
    tokenHash: requiredString(row.token_hash, 'mobile_sessions.token_hash'),
    userId: requiredString(row.user_id, 'mobile_sessions.user_id'),
    deviceId: typeof row.device_id === 'string' ? row.device_id : null,
    expiresAt: requiredString(row.expires_at, 'mobile_sessions.expires_at'),
    revokedAt: typeof row.revoked_at === 'string' ? row.revoked_at : null,
  }
}

function kindForSessionId(id: string): MobileSessionKind | null {
  if (id.startsWith('access:')) return 'access'
  if (id.startsWith('refresh:')) return 'refresh'
  return null
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Expected ${field} to be a string`)
  return value
}
