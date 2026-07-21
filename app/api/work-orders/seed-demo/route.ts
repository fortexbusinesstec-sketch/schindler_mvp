import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function POST(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const [{ default: db }, { createWorkOrder }] = await Promise.all([
      import('@/lib/db'),
      import('@/lib/mobile/orders/work-order-service'),
    ]);
    const { seedDefaultTaskTemplates } = await import('@/lib/mobile/orders/seed-task-templates');
    await seedDefaultTaskTemplates(db);

    const client = await db.execute({ sql: 'SELECT id FROM client LIMIT 1', args: [] });
    const costCenterA = await db.execute({
      sql: "SELECT id FROM cost_center WHERE name LIKE '%centro%A%' LIMIT 1",
      args: [],
    });
    const costCenterB = await db.execute({
      sql: "SELECT id FROM cost_center WHERE name LIKE '%centro%B%' LIMIT 1",
      args: [],
    });
    const equipmentAsc = await db.execute({
      sql: "SELECT id FROM equipment WHERE code_sap_equipment LIKE '%ASC-001%' LIMIT 1",
      args: [],
    });
    const equipmentEsc = await db.execute({
      sql: "SELECT id FROM equipment WHERE code_sap_equipment LIKE '%ESC-003%' LIMIT 1",
      args: [],
    });
    const technicians = await db.execute({
      sql: "SELECT id FROM users WHERE role = 'TECHNICIAN' ORDER BY id ASC LIMIT 2",
      args: [],
    });
    const component = await db.execute({
      sql: 'SELECT id FROM components WHERE is_active = 1 LIMIT 1',
      args: [],
    });

    const clientId = stringId(client.rows[0]?.id);
    const ccA = stringId(costCenterA.rows[0]?.id) ?? stringId(costCenterB.rows[0]?.id);
    const ccB = stringId(costCenterB.rows[0]?.id) ?? ccA;
    const eqAsc = stringId(equipmentAsc.rows[0]?.id) ?? stringId(equipmentEsc.rows[0]?.id);
    const eqEsc = stringId(equipmentEsc.rows[0]?.id) ?? eqAsc;
    const tech1 = stringId(technicians.rows[0]?.id);
    const tech2 = stringId(technicians.rows[1]?.id) ?? tech1;
    const componentId = stringId(component.rows[0]?.id);

    if (!clientId || !ccA || !eqAsc || !tech1) {
      return NextResponse.json(
        { error: 'Faltan datos base (cliente, centro de costo, equipo o técnico) para crear demos' },
        { status: 400 },
      );
    }

    const { randomUUID } = await import('node:crypto');
    const fixedWorkOrderId = (workOrderId: string) => {
      let used = false;
      return () => {
        if (!used) {
          used = true;
          return workOrderId;
        }
        return randomUUID();
      };
    };

    await createWorkOrder({
      work_order_type: 'EMERGENCY',
      creation_source: 'CALL_CENTER',
      client_id: clientId,
      cost_center_id: ccA,
      equipment_id: eqAsc,
      emergency_type: 'ELEVATOR_STOPPED',
      emergency_justification: 'Ascensor detenido (demo)',
      assigned_technician_id: tech1,
      status: 'completed',
      visit_date_time: '2026-07-17 10:00:00',
    }, { client: db, createId: fixedWorkOrderId('OT-001') });

    await createWorkOrder({
      work_order_type: 'CORRECTIVE',
      creation_source: 'AHEAD',
      client_id: clientId,
      cost_center_id: ccA,
      equipment_id: eqAsc,
      component_id: componentId,
      action_type: 'REPAIR',
      corrective_justification: 'Correctiva demo en progreso',
      assigned_technician_id: tech1,
      status: 'in_progress',
      visit_date_time: '2026-07-19 14:30:00',
    }, { client: db, createId: fixedWorkOrderId('OT-002') });

    await createWorkOrder({
      work_order_type: 'CORRECTIVE',
      creation_source: 'AHEAD',
      client_id: clientId,
      cost_center_id: ccB ?? ccA,
      equipment_id: eqEsc ?? eqAsc,
      component_id: componentId,
      action_type: 'REPLACEMENT',
      corrective_justification: 'Correctiva demo pendiente',
      assigned_technician_id: tech2 ?? tech1,
      status: 'pending',
      visit_date_time: '2026-07-19 16:45:00',
    }, { client: db, createId: fixedWorkOrderId('OT-003') });

    return NextResponse.json({
      success: true,
      message: 'Datos demo de órdenes de trabajo creados exitosamente',
    });
  } catch (error) {
    console.error('Error seeding demo work orders:', error);
    return NextResponse.json(
      { error: 'Error al crear datos demo', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

function stringId(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
