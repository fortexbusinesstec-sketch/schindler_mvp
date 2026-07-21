import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { initializeDatabase } = await import('@/lib/init-db');
    await initializeDatabase();
    return NextResponse.json({ 
      success: true, 
      message: 'Database initialized successfully' 
    });
  } catch (error) {
    console.error('Error initializing database:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: 'Error initializing database',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
