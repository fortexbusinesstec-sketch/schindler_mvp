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
    // Verificar conexión y usuarios
    const result = await db.execute({
      sql: 'SELECT id, full_name, email, role, is_active FROM users LIMIT 10',
      args: []
    });

    return NextResponse.json({
      success: true,
      message: 'Base de datos conectada correctamente',
      users: result.rows,
      userCount: result.rows.length
    });
  } catch (error) {
    console.error('Error verificando base de datos:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error conectando a la base de datos',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
