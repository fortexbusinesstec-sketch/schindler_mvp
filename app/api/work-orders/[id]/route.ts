import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    const result = await db.execute({
      sql: `
        SELECT 
          wo.*,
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
        WHERE wo.id = ?
      `,
      args: [id]
    });
    
    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Work order not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ workOrder: result.rows[0] });
  } catch (error) {
    console.error('Error in GET /api/work-orders/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to fetch work order' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const data = await request.json();
    
    const { status, visit_date_time, technician_observations } = data;
    
    await db.execute({
      sql: `
        UPDATE work_orders 
        SET status = ?, visit_date_time = ?, technician_observations = ?
        WHERE id = ?
      `,
      args: [status, visit_date_time || null, technician_observations || null, id]
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in PUT /api/work-orders/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to update work order' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await db.execute({
      sql: 'DELETE FROM work_orders WHERE id = ?',
      args: [id]
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in DELETE /api/work-orders/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to delete work order' },
      { status: 500 }
    );
  }
}
