import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    
    const clientId = searchParams.get('clientId');
    const costCenterId = searchParams.get('costCenterId');
    const status = searchParams.get('status');
    const workOrderType = searchParams.get('workOrderType');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    
    let sql = `
      SELECT 
        wo.id,
        wo.work_order_type,
        wo.creation_source,
        wo.client_id,
        wo.cost_center_id,
        wo.equipment_id,
        wo.emergency_type,
        wo.emergency_justification,
        wo.corrective_justification,
        wo.sap_order_id,
        wo.assigned_technician_id,
        wo.status,
        wo.issued_by_notes,
        wo.visit_date_time,
        c.name as client_name,
        cc.name as cost_center_name,
        e.code_sap_equipment as equipment_code,
        te.description as equipment_type,
        u.full_name as technician_name,
        u.sap_employee_id as technician_sap_id
      FROM work_orders wo
      LEFT JOIN client c ON wo.client_id = c.id
      LEFT JOIN cost_center cc ON wo.cost_center_id = cc.id
      LEFT JOIN equipment e ON wo.equipment_id = e.id
      LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
      LEFT JOIN users u ON wo.assigned_technician_id = u.id
      WHERE 1=1
    `;
    
    const params: any[] = [];
    
    if (clientId) {
      sql += ` AND wo.client_id = ?`;
      params.push(clientId);
    }
    
    if (costCenterId) {
      sql += ` AND wo.cost_center_id = ?`;
      params.push(costCenterId);
    }
    
    if (status) {
      sql += ` AND wo.status = ?`;
      params.push(status);
    }
    
    if (workOrderType) {
      sql += ` AND wo.work_order_type = ?`;
      params.push(workOrderType);
    }
    
    sql += ` ORDER BY wo.id DESC`;
    
    const result = await db.execute({
      sql,
      args: params
    });
    
    return NextResponse.json({ workOrders: result.rows });
  } catch (error) {
    console.error('Error in GET /api/work-orders:', error);
    return NextResponse.json(
      { error: 'Failed to fetch work orders' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const data = await request.json();
    
    const {
      work_order_type,
      creation_source,
      client_id,
      cost_center_id,
      equipment_id,
      emergency_type,
      emergency_justification,
      corrective_justification,
      sap_order_id,
      assigned_technician_id,
      status,
      issued_by_notes,
      visit_date_time,
    } = data;
    
    const id = `WO-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    
    await db.execute({
      sql: `
        INSERT INTO work_orders (
          id, work_order_type, creation_source, client_id, cost_center_id, equipment_id,
          emergency_type, emergency_justification, corrective_justification, sap_order_id,
          assigned_technician_id, status, issued_by_notes, visit_date_time
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        work_order_type,
        creation_source,
        client_id,
        cost_center_id,
        equipment_id,
        emergency_type || null,
        emergency_justification || null,
        corrective_justification || null,
        sap_order_id || null,
        assigned_technician_id,
        status || 'pending',
        issued_by_notes || null,
        visit_date_time || null
      ]
    });
    
    return NextResponse.json({ 
      success: true, 
      workOrder: { id, ...data } 
    });
  } catch (error) {
    console.error('Error in POST /api/work-orders:', error);
    return NextResponse.json(
      { error: 'Failed to create work order' },
      { status: 500 }
    );
  }
}