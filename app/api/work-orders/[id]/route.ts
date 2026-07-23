import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';
import {
  selectTaskTemplate,
  snapshotTasks,
  type WorkOrderType,
} from '@/lib/mobile/orders/work-order-service';
import {
  countActiveTaskTemplates,
  seedDefaultTaskTemplates,
} from '@/lib/mobile/orders/seed-task-templates';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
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
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { id } = await params;
    const data = await request.json();
    const { status, visit_date_time, technician_observations } = data;
    const transaction = await db.transaction('write');

    try {
      const existing = await transaction.execute({
        sql: `SELECT assigned_technician_id, server_revision, work_order_type, component_id, emergency_type
              FROM work_orders
              WHERE id = ?`,
        args: [id],
      });
      const current = existing.rows[0];

      if (current) {
        const previousTechnicianId = typeof current.assigned_technician_id === 'string'
          ? current.assigned_technician_id
          : null;
        const assignedTechnicianId = typeof data.assigned_technician_id === 'string'
          ? data.assigned_technician_id
          : previousTechnicianId;
        const currentRevision = integerOr(current.server_revision, 1);
        const nextRevision = currentRevision + 1;
        const updatedAt = new Date().toISOString();
        const snappedTaskCount = await snapshotMissingTasksInTransaction(transaction, {
          id,
          workOrderType: current.work_order_type,
          componentId: typeof current.component_id === 'string' ? current.component_id : null,
          emergencyType: typeof current.emergency_type === 'string' ? current.emergency_type : null,
        });

        await transaction.execute({
          sql: `UPDATE work_orders
                SET status = ?, visit_date_time = ?, technician_observations = ?,
                    assigned_technician_id = ?, server_revision = server_revision + 1, updated_at = ?
                WHERE id = ?`,
          args: [status, visit_date_time || null, technician_observations || null, assignedTechnicianId, updatedAt, id],
        });
        await transaction.execute({
          sql: `INSERT INTO mobile_change_log (
                  work_order_id, entity_type, entity_id, operation, revision, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?)`,
          args: [
            id,
            'WORK_ORDER',
            id,
            'UPDATE',
            nextRevision,
            JSON.stringify({
              status,
              assigned_technician_id: assignedTechnicianId,
              previous_assigned_technician_id: previousTechnicianId,
              ...(snappedTaskCount > 0
                ? { reason: 'TASK_TEMPLATE_BACKFILL', task_count: snappedTaskCount }
                : {}),
            }),
          ],
        });
      }

      await transaction.commit();
    } catch (error) {
      if (!transaction.closed) await transaction.rollback();
      throw error;
    } finally {
      if (!transaction.closed) transaction.close();
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in PUT /api/work-orders/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to update work order' },
      { status: 500 }
    );
  }
}

async function snapshotMissingTasksInTransaction(
  transaction: { execute: typeof db.execute },
  order: {
    id: string
    workOrderType: unknown
    componentId: string | null
    emergencyType: string | null
  },
): Promise<number> {
  if (order.workOrderType !== 'CORRECTIVE' && order.workOrderType !== 'EMERGENCY') return 0

  const existingTasks = await transaction.execute({
    sql: 'SELECT COUNT(*) AS count FROM work_order_tasks WHERE work_order_id = ?',
    args: [order.id],
  })
  const existingCount = integerOr(existingTasks.rows[0]?.count, 0)
  if (existingCount > 0) return 0

  let templates = await selectTaskTemplate({
    workOrderType: order.workOrderType as WorkOrderType,
    componentId: order.componentId,
    emergencyType: order.emergencyType,
  }, transaction)

  if (templates.length === 0 && await countActiveTaskTemplates(transaction) === 0) {
    await seedDefaultTaskTemplates({
      execute: (statement) => transaction.execute(statement),
      batch: async (statements) => {
        const results: import('@libsql/client').ResultSet[] = []
        for (const stmt of statements) {
          results.push(await transaction.execute(Array.isArray(stmt) ? { sql: stmt[0], args: stmt[1] } : stmt))
        }
        return results
      },
    })
    templates = await selectTaskTemplate({
      workOrderType: order.workOrderType as WorkOrderType,
      componentId: order.componentId,
      emergencyType: order.emergencyType,
    }, transaction)
  }

  for (const statement of snapshotTasks(order.id, templates, randomUUID)) {
    await transaction.execute(statement)
  }
  return templates.length
}

function integerOr(value: unknown, fallback: number): number {

  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) return Number(value);
  return fallback;
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { id } = await params;
    const transaction = await db.transaction('write');

    try {
      const existing = await transaction.execute({
        sql: `SELECT assigned_technician_id, server_revision
              FROM work_orders
              WHERE id = ?`,
        args: [id],
      });
      const current = existing.rows[0];
      if (!current) {
        await transaction.rollback();
        return NextResponse.json({ error: 'Work order not found' }, { status: 404 });
      }

      const assignedTechnicianId = typeof current.assigned_technician_id === 'string'
        ? current.assigned_technician_id
        : null;
      const nextRevision = integerOr(current.server_revision, 1) + 1;
      const updatedAt = new Date().toISOString();
      await transaction.execute({
        sql: `UPDATE work_orders
              SET status = 'cancelled', server_revision = server_revision + 1, updated_at = ?
              WHERE id = ?`,
        args: [updatedAt, id],
      });
      await transaction.execute({
        sql: `INSERT INTO mobile_change_log (
                work_order_id, entity_type, entity_id, operation, revision, payload_json
              ) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          'WORK_ORDER',
          id,
          'CANCEL',
          nextRevision,
          JSON.stringify({
            status: 'cancelled',
            assigned_technician_id: assignedTechnicianId,
            previous_assigned_technician_id: assignedTechnicianId,
          }),
        ],
      });
      await transaction.commit();
      return NextResponse.json({ success: true });
    } catch (error) {
      if (!transaction.closed) await transaction.rollback();
      throw error;
    } finally {
      if (!transaction.closed) transaction.close();
    }
  } catch (error) {
    console.error('Error in DELETE /api/work-orders/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to delete work order' },
      { status: 500 }
    );
  }
}
