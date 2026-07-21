import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';

export async function GET(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const [
      equipmentResult,
      usersResult,
      clientsResult,
      workOrdersResult,
      completedWorkOrdersResult,
      costCentersResult,
      componentsResult,
      recentWorkOrdersResult,
      equipmentTypesResult
    ] = await Promise.all([
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM equipment',
        args: []
      }),
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM users WHERE is_active = 1',
        args: []
      }),
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM client WHERE status = ?',
        args: ['ACTIVO']
      }),
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM work_orders WHERE status IN (?, ?, ?)',
        args: ['pending', 'assigned', 'in_progress']
      }),
      db.execute({
        sql: `
          SELECT COUNT(*) as count FROM work_orders 
          WHERE status = ? 
          AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
        `,
        args: ['completed']
      }),
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM cost_center',
        args: []
      }),
      db.execute({
        sql: 'SELECT COUNT(*) as count FROM components WHERE is_active = 1',
        args: []
      }),
      db.execute({
        sql: `
          SELECT 
            wo.id,
            wo.work_order_type,
            wo.status,
            wo.created_at,
            u.full_name as technician_name,
            CASE 
              WHEN wo.status = 'completed' THEN 'Completada'
              WHEN wo.status = 'in_progress' THEN 'En progreso'
              WHEN wo.status = 'assigned' THEN 'Asignada'
              WHEN wo.status = 'pending' THEN 'Pendiente'
              ELSE wo.status
            END as status_text
          FROM work_orders wo
          LEFT JOIN users u ON wo.assigned_technician_id = u.id
          ORDER BY wo.created_at DESC
          LIMIT 5
        `,
        args: []
      }),
      db.execute({
        sql: `
          SELECT 
            te.description,
            COUNT(*) as count
          FROM equipment e
          JOIN type_equipment te ON e.type_equipment_id = te.id
          GROUP BY te.description
        `,
        args: []
      })
    ]);

    return NextResponse.json({
      success: true,
      data: {
        kpis: {
          totalEquipment: equipmentResult.rows[0]?.count || 0,
          totalUsers: usersResult.rows[0]?.count || 0,
          totalClients: clientsResult.rows[0]?.count || 0,
          activeWorkOrders: workOrdersResult.rows[0]?.count || 0,
          completedWorkOrders: completedWorkOrdersResult.rows[0]?.count || 0,
          totalCostCenters: costCentersResult.rows[0]?.count || 0,
          totalComponents: componentsResult.rows[0]?.count || 0,
        },
        recentWorkOrders: recentWorkOrdersResult.rows,
        equipmentTypes: equipmentTypesResult.rows,
      }
    });
  } catch (error) {
    console.error('Error getting dashboard data:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error obteniendo datos del dashboard',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
