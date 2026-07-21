import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { db } = await import('@/lib/db');
    // Probar conexión simple
    const result = await db.execute({
      sql: 'SELECT 1 as test',
      args: []
    });

    return NextResponse.json({
      success: true,
      message: 'Conexión a base de datos exitosa',
      result: result.rows[0]
    });
  } catch (error) {
    console.error('Error de conexión:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error de conexión a base de datos',
        error: error instanceof Error ? error.message : 'Unknown error',
        details: error instanceof Error ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}
