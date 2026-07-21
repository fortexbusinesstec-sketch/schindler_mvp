import { NextResponse } from 'next/server'

/**
 * Keep maintenance endpoints undiscoverable in production without loading their
 * database or destructive implementation modules.
 */
export function maintenanceRouteUnavailable(): NextResponse | null {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_MAINTENANCE_ROUTES !== 'true') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  return null
}
