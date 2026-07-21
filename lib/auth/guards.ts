import { NextResponse } from 'next/server'

import { db } from '@/lib/db'
import { readWebSessionByToken, type WebSessionUser, WEB_SESSION_COOKIE } from '@/lib/auth/web-session'

export type RequestGuard =
  | { ok: true; user: WebSessionUser }
  | { ok: false; response: NextResponse }

export async function requireAdminRequest(request: Request): Promise<RequestGuard> {
  const session = await requireWebSessionRequest(request)
  if (!session.ok) return session
  if (session.user.role !== 'ADMIN') return forbidden()
  return session
}

export async function requireTechnicianOrAdminForOrder(
  request: Request,
  orderId: string,
  knownSession?: WebSessionUser,
): Promise<RequestGuard> {
  const session: RequestGuard = knownSession
    ? { ok: true, user: knownSession }
    : await requireWebSessionRequest(request)
  if (!session.ok) return session
  if (session.user.role === 'ADMIN') return session
  if (session.user.role !== 'TECHNICIAN') return forbidden()

  const assignment = await db.execute({
    sql: `SELECT 1
          FROM work_orders
          WHERE id = ?
            AND assigned_technician_id = ?
          LIMIT 1`,
    args: [orderId, session.user.id],
  })
  return assignment.rows.length === 1 ? session : forbidden()
}

export async function requireMaintenanceRequest(request: Request): Promise<RequestGuard> {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_MAINTENANCE_ROUTES !== 'true') {
    return { ok: false, response: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  }
  return requireAdminRequest(request)
}

export async function requireWebSessionRequest(request: Request): Promise<RequestGuard> {
  const token = cookieValue(request.headers.get('cookie'), WEB_SESSION_COOKIE)
  const user = await readWebSessionByToken(token)
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!isSameOriginRequest(request)) return forbidden()
  return { ok: true, user }
}

export function isSameOriginHeaders(headerStore: Headers): boolean {
  const origin = headerStore.get('origin')
  const expectedHost = (headerStore.get('x-forwarded-host') ?? headerStore.get('host'))?.split(',')[0]?.trim()
  if (!origin || !expectedHost) return false
  try {
    return new URL(origin).host === expectedHost
  } catch {
    return false
  }
}

function isSameOriginRequest(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return true
  return isSameOriginHeaders(request.headers)
}

function cookieValue(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=') || undefined
  }
  return undefined
}

function forbidden(): RequestGuard {
  return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
}
