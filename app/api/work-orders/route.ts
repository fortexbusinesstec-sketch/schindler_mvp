import { NextResponse } from 'next/server';
import type { InValue } from '@libsql/client';
import db from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';
import { createWorkOrder, type CreateWorkOrderInput } from '@/lib/mobile/orders/work-order-service';

export async function GET(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { searchParams } = new URL(request.url);
    
    const clientId = searchParams.get('clientId');
    const costCenterId = searchParams.get('costCenterId');
    const status = searchParams.get('status');
    const workOrderType = searchParams.get('workOrderType');
    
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
    
    const params: InValue[] = [];
    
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
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const data: unknown = await request.json();
    const input = parseWorkOrderInput(data);
    if (!input) {
      return NextResponse.json({ error: 'Invalid work order payload' }, { status: 400 });
    }

    const { workOrder, taskCount, warning } = await createWorkOrder(input);
    
    return NextResponse.json({ 
      success: true, 
      workOrder,
      taskCount,
      warning,
    });
  } catch (error) {
    console.error('Error in POST /api/work-orders:', error);
    return NextResponse.json(
      { error: 'Failed to create work order' },
      { status: 500 }
    );
  }
}

function parseWorkOrderInput(value: unknown): CreateWorkOrderInput | null {
  if (!isRecord(value)) return null;

  const workOrderType = stringFrom(value.work_order_type);
  const creationSource = stringFrom(value.creation_source);
  const clientId = requiredString(value.client_id);
  const costCenterId = requiredString(value.cost_center_id);
  const equipmentId = requiredString(value.equipment_id);
  const technicianId = requiredString(value.assigned_technician_id);
  if (!workOrderType || !creationSource || !clientId || !costCenterId || !equipmentId || !technicianId) return null;
  if (!isOneOf(workOrderType, ['CORRECTIVE', 'EMERGENCY']) || !isOneOf(creationSource, ['CALL_CENTER', 'AHEAD', 'TECHNICIAN'])) return null;

  const input: CreateWorkOrderInput = {
    work_order_type: workOrderType,
    creation_source: creationSource,
    client_id: clientId,
    cost_center_id: costCenterId,
    equipment_id: equipmentId,
    assigned_technician_id: technicianId,
  };

  if (!copyOptionalString(value, 'component_id', input)
    || !copyOptionalString(value, 'action_type', input)
    || !copyOptionalString(value, 'emergency_type', input)
    || !copyOptionalString(value, 'emergency_justification', input)
    || !copyOptionalString(value, 'corrective_justification', input)
    || !copyOptionalString(value, 'sap_order_id', input)
    || !copyOptionalString(value, 'issued_by_notes', input)
    || !copyOptionalString(value, 'visit_date_time', input)
    || !copyStatus(value, input)) return null;

  if (input.work_order_type === 'CORRECTIVE') {
    if (!requiredString(input.component_id) || !isOneOf(input.action_type, ['REPLACEMENT', 'REPAIR', 'SUPPLY']) || !requiredString(input.corrective_justification)) return null;
  }

  if (input.work_order_type === 'EMERGENCY') {
    if (!isOneOf(input.emergency_type, ['ELEVATOR_STOPPED', 'TRAPPED_PERSONS', 'OTHER_INCIDENT']) || !requiredString(input.emergency_justification)) return null;
  }

  return input;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringFrom(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function requiredString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function copyOptionalString(
  source: Record<string, unknown>,
  key: 'component_id' | 'action_type' | 'emergency_type' | 'emergency_justification' | 'corrective_justification' | 'sap_order_id' | 'issued_by_notes' | 'visit_date_time',
  target: CreateWorkOrderInput,
): boolean {
  if (!(key in source)) return true;
  const value = source[key];
  if (typeof value !== 'string' && value !== null) return false;
  target[key] = value;
  return true;
}

function copyStatus(source: Record<string, unknown>, target: CreateWorkOrderInput): boolean {
  if (!('status' in source)) return true;
  const status = source.status;
  if (!isOneOf(status, ['pending', 'assigned', 'in_progress', 'completed', 'cancelled'])) return false;
  target.status = status;
  return true;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}
