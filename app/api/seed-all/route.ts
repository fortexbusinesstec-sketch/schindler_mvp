import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const [{ db }, { hashPassword }] = await Promise.all([
      import('@/lib/db'),
      import('@/lib/mobile/security/passwords'),
    ]);
    // 1. Verificar si hay datos existentes
    const clientsResult = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM client',
      args: []
    });
    
    const existingClients = Number(clientsResult.rows[0]?.count || 0);
    
    if (existingClients > 0) {
      return NextResponse.json({
        success: true,
        message: 'Ya existen datos en la base de datos',
        data: { clients: existingClients },
        warning: 'No se crearon datos nuevos porque ya existen registros'
      });
    }
    
    // 2. Crear cliente demo
    const clientId = 'CLIENT-001';
    await db.execute({
      sql: 'INSERT INTO client (id, name, billing_address, billing_email, status) VALUES (?, ?, ?, ?, ?)',
      args: [clientId, 'Schindler S.A.', 'Av. Principal 123, Santiago', 'admin@schindler.cl', 'ACTIVO']
    });
    
    // 3. Crear centros de costo
    const costCenters = [
      { id: 'CC-001', name: 'Centro A', address: 'Dirección Centro A', district: 'Santiago' },
      { id: 'CC-002', name: 'Centro B', address: 'Dirección Centro B', district: 'Providencia' },
    ];
    
    for (const cc of costCenters) {
      await db.execute({
        sql: 'INSERT INTO cost_center (id, client_id, name, address, district, latitude, longitude, contact_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [cc.id, clientId, cc.name, cc.address, cc.district || null, null, null, null]
      });
    }
    
    // 4. Crear tipos de equipo
    await db.execute({
      sql: 'INSERT OR IGNORE INTO type_equipment (id, description) VALUES (?, ?)',
      args: ['TYPE-001', 'ASCENSOR']
    });
    await db.execute({
      sql: 'INSERT OR IGNORE INTO type_equipment (id, description) VALUES (?, ?)',
      args: ['TYPE-002', 'ESCALERA']
    });
    
    // 5. Crear modelos
    await db.execute({
      sql: 'INSERT OR IGNORE INTO model (id, description) VALUES (?, ?)',
      args: ['MODEL-001', 'MODELO ESTANDAR']
    });
    
    // 6. Crear equipos
    const equipments = [
      { 
        id: 'EQ-001', 
        code: 'ASC-001', 
        ccId: 'CC-001', 
        typeId: 'TYPE-001',
        modelId: 'MODEL-001'
      },
      { 
        id: 'EQ-002', 
        code: 'ESC-003', 
        ccId: 'CC-002', 
        typeId: 'TYPE-002',
        modelId: 'MODEL-001'
      },
    ];
    
    for (const eq of equipments) {
      await db.execute({
        sql: 'INSERT INTO equipment (id, cost_center_id, code_sap_equipment, type_equipment_id, model_id, status) VALUES (?, ?, ?, ?, ?, ?)',
        args: [eq.id, eq.ccId, eq.code, eq.typeId, eq.modelId, 'OPERATIVO']
      });
    }
    
    // 7. Crear componentes
    const components = [
      { id: 'COMP-001', name: 'Motor', model: 'MOTOR-2000', currentStatus: 'OK' },
      { id: 'COMP-002', name: 'Cable de Tracción', model: 'CABLE-500', currentStatus: 'WORN' },
    ];
    
    for (const comp of components) {
      await db.execute({
        sql: 'INSERT INTO components (id, name, model, description, functionality, is_active, is_critical) VALUES (?, ?, ?, ?, ?, ?, ?)',
        args: [comp.id, comp.name, comp.model, `Descripción ${comp.name}`, 'Funcionalidad básica', 1, 0]
      });
      
      // Asociar componentes a equipos
      await db.execute({
        sql: 'INSERT INTO equipment_components (id, equipment_id, component_id, current_status) VALUES (?, ?, ?, ?)',
        args: [`EC-${comp.id}`, 'EQ-001', comp.id, comp.currentStatus]
      });
    }
    
    // 8. Crear usuarios técnicos
    const technicians = [
      { id: 'TECH-001', name: 'Nicolás', sapId: 'SAP-NICOLAS-001', password: 'tecnico123' },
      { id: 'TECH-002', name: 'Carlos', sapId: 'SAP-CARLOS-001', password: 'tecnico123' },
    ];
    
    for (const tech of technicians) {
      const passwordHash = await hashPassword(tech.password);
      await db.execute({
        sql: 'INSERT INTO users (id, full_name, email, role, sap_employee_id, password, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
        args: [tech.id, tech.name, `${tech.name.toLowerCase()}@schindler.cl`, 'TECHNICIAN', tech.sapId, passwordHash, 1]
      });
    }
    
    // 9. Crear órdenes de trabajo demo (via createWorkOrder so tasks are snapshotted)
    const { createWorkOrder } = await import('@/lib/mobile/orders/work-order-service');
    const { seedDefaultTaskTemplates } = await import('@/lib/mobile/orders/seed-task-templates');
    await seedDefaultTaskTemplates(db);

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
      cost_center_id: 'CC-001',
      equipment_id: 'EQ-001',
      emergency_type: 'ELEVATOR_STOPPED',
      emergency_justification: 'Ascensor detenido entre pisos',
      assigned_technician_id: 'TECH-001',
      status: 'completed',
      visit_date_time: '2026-07-17 10:00:00',
    }, { client: db, createId: fixedWorkOrderId('OT-001') });

    await createWorkOrder({
      work_order_type: 'CORRECTIVE',
      creation_source: 'AHEAD',
      client_id: clientId,
      cost_center_id: 'CC-001',
      equipment_id: 'EQ-001',
      component_id: 'COMP-001',
      action_type: 'REPAIR',
      corrective_justification: 'Mantenimiento correctivo demo',
      assigned_technician_id: 'TECH-001',
      status: 'in_progress',
      visit_date_time: '2026-07-19 14:30:00',
    }, { client: db, createId: fixedWorkOrderId('OT-002') });

    await createWorkOrder({
      work_order_type: 'CORRECTIVE',
      creation_source: 'AHEAD',
      client_id: clientId,
      cost_center_id: 'CC-002',
      equipment_id: 'EQ-002',
      component_id: 'COMP-002',
      action_type: 'REPLACEMENT',
      corrective_justification: 'Reemplazo demo',
      assigned_technician_id: 'TECH-002',
      status: 'pending',
      visit_date_time: '2026-07-19 16:45:00',
    }, { client: db, createId: fixedWorkOrderId('OT-003') });
    
    return NextResponse.json({
      success: true,
      message: 'Datos demo creados exitosamente',
      data: {
        client: clientId,
        costCenters: costCenters.length,
        equipments: equipments.length,
        components: components.length,
        technicians: technicians.length
      }
    });
    
  } catch (error) {
    console.error('Error seeding all data:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Error al crear datos demo',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
