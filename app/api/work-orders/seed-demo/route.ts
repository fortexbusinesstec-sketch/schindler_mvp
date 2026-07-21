import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function POST(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { default: db } = await import('@/lib/db');
    await db.execute({
      sql: `
        INSERT OR REPLACE INTO work_orders (
          id, work_order_type, creation_source, client_id, cost_center_id, equipment_id,
          assigned_technician_id, status, created_at
        ) VALUES 
        ('OT-001', 'EMERGENCY', 'CALL_CENTER', 
         (SELECT id FROM client LIMIT 1),
         (SELECT id FROM cost_center WHERE name LIKE '%centro%A%' LIMIT 1),
         (SELECT id FROM equipment WHERE code_sap_equipment LIKE '%ASC-001%' LIMIT 1),
         (SELECT id FROM users WHERE role = 'TECHNICIAN' LIMIT 1),
         'completed', '2026-07-17 10:00:00'),
        
        ('OT-002', 'CORRECTIVE', 'AHEAD',
         (SELECT id FROM client LIMIT 1),
         (SELECT id FROM cost_center WHERE name LIKE '%centro%A%' LIMIT 1),
         (SELECT id FROM equipment WHERE code_sap_equipment LIKE '%ASC-001%' LIMIT 1),
         (SELECT id FROM users WHERE role = 'TECHNICIAN' LIMIT 1),
         'in_progress', '2026-07-19 14:30:00'),
        
        ('OT-003', 'CORRECTIVE', 'AHEAD',
         (SELECT id FROM client LIMIT 1),
         (SELECT id FROM cost_center WHERE name LIKE '%centro%B%' LIMIT 1),
         (SELECT id FROM equipment WHERE code_sap_equipment LIKE '%ESC-003%' LIMIT 1),
         (SELECT id FROM users WHERE role = 'TECHNICIAN' ORDER BY id DESC LIMIT 1),
         'pending', '2026-07-19 16:45:00')
      `,
      args: []
    });
    
    return NextResponse.json({
      success: true,
      message: 'Datos demo de órdenes de trabajo creados exitosamente'
    });
  } catch (error) {
    console.error('Error seeding demo work orders:', error);
    return NextResponse.json(
      { error: 'Error al crear datos demo', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
