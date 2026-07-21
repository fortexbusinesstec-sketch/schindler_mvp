import { randomUUID } from 'node:crypto'

import type { Client, InStatement } from '@libsql/client'

import { db } from '@/lib/db'
import { seedDefaultTaskTemplates } from '@/lib/mobile/orders/seed-task-templates'
import {
  selectTaskTemplate,
  snapshotTasks,
  type WorkOrderDatabase,
  type WorkOrderType,
} from '@/lib/mobile/orders/work-order-service'

export interface BackfillWorkOrderTasksOptions {
  client?: WorkOrderDatabase
  createId?: () => string
  /** When true, seed default WORK_ORDER_TYPE templates if the catalog is empty. */
  ensureTemplates?: boolean
  workOrderIds?: string[]
}

export interface BackfilledWorkOrder {
  workOrderId: string
  taskCount: number
  previousRevision: number
  nextRevision: number
}

export interface BackfillWorkOrderTasksResult {
  scanned: number
  backfilled: BackfilledWorkOrder[]
  skippedWithTasks: number
  skippedNoTemplates: string[]
}

export async function backfillWorkOrderTasks(
  options: BackfillWorkOrderTasksOptions = {},
): Promise<BackfillWorkOrderTasksResult> {
  const client = options.client ?? (db as WorkOrderDatabase)
  const createId = options.createId ?? randomUUID
  if (options.ensureTemplates !== false) {
    await seedDefaultTaskTemplates(client)
  }

  const emptyOrders = await loadEmptyWorkOrders(client, options.workOrderIds)
  const backfilled: BackfilledWorkOrder[] = []
  const skippedNoTemplates: string[] = []

  for (const order of emptyOrders) {
    const templates = await selectTaskTemplate({
      workOrderType: order.workOrderType,
      componentId: order.componentId,
      emergencyType: order.emergencyType,
    }, client)

    if (templates.length === 0) {
      skippedNoTemplates.push(order.id)
      continue
    }

    const nextRevision = order.serverRevision + 1
    const updatedAt = new Date().toISOString()
    const statements: InStatement[] = [
      ...snapshotTasks(order.id, templates, createId),
      {
        sql: `UPDATE work_orders
              SET server_revision = ?, updated_at = ?
              WHERE id = ?
                AND NOT EXISTS (
                  SELECT 1 FROM work_order_tasks WHERE work_order_id = ?
                )`,
        args: [nextRevision, updatedAt, order.id, order.id],
      },
      {
        sql: `INSERT INTO mobile_change_log (
                work_order_id, entity_type, entity_id, operation, revision, payload_json
              ) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          order.id,
          'WORK_ORDER',
          order.id,
          'UPDATE',
          nextRevision,
          JSON.stringify({
            reason: 'TASK_TEMPLATE_BACKFILL',
            assigned_technician_id: order.assignedTechnicianId,
            previous_assigned_technician_id: order.assignedTechnicianId,
            task_count: templates.length,
          }),
        ],
      },
    ]

    await client.batch(statements, 'write')

    const taskCountResult = await client.execute({
      sql: 'SELECT COUNT(*) AS count FROM work_order_tasks WHERE work_order_id = ?',
      args: [order.id],
    })
    const taskCount = numberValue(taskCountResult.rows[0]?.count)
    if (taskCount === 0) {
      // Concurrent insert won; treat as skipped.
      continue
    }

    backfilled.push({
      workOrderId: order.id,
      taskCount,
      previousRevision: order.serverRevision,
      nextRevision,
    })
  }

  return {
    scanned: emptyOrders.length,
    backfilled,
    skippedWithTasks: 0,
    skippedNoTemplates,
  }
}

interface EmptyWorkOrderRow {
  id: string
  workOrderType: WorkOrderType
  componentId: string | null
  emergencyType: string | null
  assignedTechnicianId: string | null
  serverRevision: number
}

async function loadEmptyWorkOrders(
  client: Pick<Client, 'execute'>,
  workOrderIds?: string[],
): Promise<EmptyWorkOrderRow[]> {
  const baseSql = `SELECT wo.id, wo.work_order_type, wo.component_id, wo.emergency_type,
                          wo.assigned_technician_id, wo.server_revision
                   FROM work_orders wo
                   WHERE NOT EXISTS (
                     SELECT 1 FROM work_order_tasks t WHERE t.work_order_id = wo.id
                   )
                     AND wo.status IN ('pending', 'assigned', 'in_progress')`

  const result = workOrderIds && workOrderIds.length > 0
    ? await client.execute({
      sql: `${baseSql} AND wo.id IN (${workOrderIds.map(() => '?').join(', ')}) ORDER BY wo.id`,
      args: workOrderIds,
    })
    : await client.execute(`${baseSql} ORDER BY wo.id`)

  return result.rows.flatMap((row) => {
    const id = stringValue(row.id)
    const workOrderType = row.work_order_type
    if (!id || (workOrderType !== 'CORRECTIVE' && workOrderType !== 'EMERGENCY')) return []
    return [{
      id,
      workOrderType,
      componentId: stringValue(row.component_id),
      emergencyType: stringValue(row.emergency_type),
      assignedTechnicianId: stringValue(row.assigned_technician_id),
      serverRevision: numberValue(row.server_revision) || 1,
    }]
  })
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function numberValue(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}
