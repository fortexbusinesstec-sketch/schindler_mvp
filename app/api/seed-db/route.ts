import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const [{ initializeDatabase }, { seedDatabase }] = await Promise.all([
      import('@/lib/init-db'),
      import('@/lib/seed-db'),
    ]);
    // First initialize the database schema
    await initializeDatabase();
    
    // Then seed with test data
    await seedDatabase();
    
    return NextResponse.json({ 
      success: true, 
      message: 'Database initialized and seeded successfully' 
    });
  } catch (error) {
    console.error('Error initializing and seeding database:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: 'Error initializing and seeding database',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
