import { randomUUID } from 'node:crypto'

import { cookies } from 'next/headers'

import { db } from '@/lib/db'
import { generateOpaqueToken, hashToken } from '@/lib/mobile/security/tokens'

export const WEB_SESSION_COOKIE = 'schindler_session'
export const WEB_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8

export type WebSessionUser = {
  id: string
  fullName: string
  email: string
  role: string
}

type WebSessionRow = {
  session_id: unknown
  user_id: unknown
  full_name: unknown
  email: unknown
  role: unknown
}

export async function createWebSession(userId: string): Promise<void> {
  const token = generateOpaqueToken()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + WEB_SESSION_MAX_AGE_SECONDS * 1000).toISOString()
  const sessionId = `web:${randomUUID()}`

  await db.execute({
    sql: `INSERT INTO web_sessions (id, token_hash, user_id, expires_at, last_used_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [sessionId, hashToken(token), userId, expiresAt, now.toISOString()],
  })
  await writeAuditEvent(userId, 'WEB_SESSION_CREATED', sessionId)

  const cookieStore = await cookies()
  cookieStore.set(WEB_SESSION_COOKIE, token, cookieOptions())
}

export async function readWebSession(): Promise<WebSessionUser | null> {
  const cookieStore = await cookies()
  return readWebSessionByToken(cookieStore.get(WEB_SESSION_COOKIE)?.value)
}

export async function readWebSessionByToken(token: string | undefined): Promise<WebSessionUser | null> {
  if (!token) return null

  const now = new Date().toISOString()
  const result = await db.execute({
    sql: `SELECT web_sessions.id AS session_id, users.id AS user_id, users.full_name, users.email, users.role
          FROM web_sessions
          JOIN users ON users.id = web_sessions.user_id
          WHERE web_sessions.token_hash = ?
            AND web_sessions.revoked_at IS NULL
            AND web_sessions.expires_at > ?
            AND users.is_active = 1
          LIMIT 1`,
    args: [hashToken(token), now],
  })
  const row = result.rows[0] as unknown as WebSessionRow | undefined
  if (!row) return null

  const session = toWebSessionUser(row)
  if (!session) return null

  const touch = await db.execute({
    sql: `UPDATE web_sessions
          SET last_used_at = ?
          WHERE id = ?
            AND revoked_at IS NULL
            AND expires_at > ?`,
    args: [now, String(row.session_id), now],
  })
  return touch.rowsAffected === 1 ? session : null
}

export async function revokeWebSession(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(WEB_SESSION_COOKIE)?.value
  if (token) {
    const now = new Date().toISOString()
    await db.execute({
      sql: `UPDATE web_sessions
            SET revoked_at = ?
            WHERE token_hash = ?
              AND revoked_at IS NULL`,
      args: [now, hashToken(token)],
    })
    await writeAuditEvent(null, 'WEB_SESSION_REVOKED', hashToken(token))
  }
  cookieStore.delete(WEB_SESSION_COOKIE)
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: WEB_SESSION_MAX_AGE_SECONDS,
  }
}

function toWebSessionUser(row: WebSessionRow): WebSessionUser | null {
  if (
    typeof row.session_id !== 'string' ||
    typeof row.user_id !== 'string' ||
    typeof row.full_name !== 'string' ||
    typeof row.email !== 'string' ||
    typeof row.role !== 'string'
  ) return null

  return { id: row.user_id, fullName: row.full_name, email: row.email, role: row.role }
}

async function writeAuditEvent(actorId: string | null, action: string, entityId: string): Promise<void> {
  await db.execute({
    sql: `INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, metadata_json)
          VALUES (?, ?, ?, 'WEB_SESSION', ?, '{}')`,
    args: [`audit:${randomUUID()}`, actorId, action, entityId],
  })
}
