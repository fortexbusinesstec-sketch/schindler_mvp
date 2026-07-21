import { randomUUID } from 'node:crypto'

import type { Client, InStatement } from '@libsql/client'

import { db } from '@/lib/db'
import {
  selectTaskTemplate as selectTemplates,
  type TaskTemplate,
  type TaskTemplateDatabase,
  type TaskTemplateSelectionInput,
} from '@/lib/mobile/orders/task-template-repository'
import {
  countActiveTaskTemplates,
  seedDefaultTaskTemplates,
} from '@/lib/mobile/orders/seed-task-templates'

export type WorkOrderType = 'CORRECTIVE' | 'EMERGENCY'

export interface CreateWorkOrderInput {
  work_order_type: WorkOrderType
  creation_source: 'CALL_CENTER' | 'AHEAD' | 'TECHNICIAN'
  client_id: string
  cost_center_id: string
  equipment_id: string
  component_id?: string | null
  action_type?: string | null
  emergency_type?: string | null
  emergency_justification?: string | null
  corrective_justification?: string | null
  sap_order_id?: string | null
  assigned_technician_id: string
  status?: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  issued_by_notes?: string | null
  visit_date_time?: string | null
}

export interface WorkOrderDatabase extends TaskTemplateDatabase, Pick<Client, 'batch'> {}

export interface CreateWorkOrderOptions {
  client?: WorkOrderDatabase
  createId?: () => string
}

export interface CreatedWorkOrder {
  workOrder: CreateWorkOrderInput & { id: string }
  taskCount: number
  warning: { code: 'WORK_ORDER_TASK_TEMPLATE_MISSING'; message: string } | null
}

export async function selectTaskTemplate(
  input: TaskTemplateSelectionInput,
  client: TaskTemplateDatabase = db,
): Promise<TaskTemplate[]> {
  return selectTemplates(input, client)
}

export function snapshotTasks(workOrderId: string, templates: TaskTemplate[], createId: () => string): InStatement[] {
  return templates.map((template) => ({
    sql: `INSERT INTO work_order_tasks (
            id, work_order_id, template_id, title, response_type, required, options_json,
            requires_photo, photo_category, order_index, template_version
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      createId(),
      workOrderId,
      template.id,
      template.title,
      template.responseType,
      template.required ? 1 : 0,
      template.optionsJson,
      template.requiresPhoto ? 1 : 0,
      template.photoCategory,
      template.orderIndex,
      template.templateVersion,
    ],
  }))
}

export async function createWorkOrder(
  input: CreateWorkOrderInput,
  options: CreateWorkOrderOptions = {},
): Promise<CreatedWorkOrder> {
  const client = options.client ?? db
  const createId = options.createId ?? randomUUID
  const id = createId()
  let templates = await selectTaskTemplate({
    workOrderType: input.work_order_type,
    componentId: input.component_id,
    emergencyType: input.emergency_type,
  }, client)
  if (templates.length === 0 && await countActiveTaskTemplates(client) === 0) {
    await seedDefaultTaskTemplates(client)
    templates = await selectTaskTemplate({
      workOrderType: input.work_order_type,
      componentId: input.component_id,
      emergencyType: input.emergency_type,
    }, client)
  }
  const taskStatements = snapshotTasks(id, templates, createId)
  const warning = templates.length === 0
    ? { code: 'WORK_ORDER_TASK_TEMPLATE_MISSING' as const, message: 'No active task template applies to this work order' }
    : null
  const workOrder = { id, ...input }

  const statements: InStatement[] = [
    {
      sql: `INSERT INTO work_orders (
              id, work_order_type, creation_source, client_id, cost_center_id, equipment_id,
              component_id, action_type, emergency_type, emergency_justification,
              corrective_justification, sap_order_id, assigned_technician_id, status,
              issued_by_notes, visit_date_time, server_revision
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.work_order_type,
        input.creation_source,
        input.client_id,
        input.cost_center_id,
        input.equipment_id,
        input.component_id ?? null,
        input.action_type ?? null,
        input.emergency_type ?? null,
        input.emergency_justification ?? null,
        input.corrective_justification ?? null,
        input.sap_order_id ?? null,
        input.assigned_technician_id,
        input.status ?? 'pending',
        input.issued_by_notes ?? null,
        input.visit_date_time ?? null,
        1,
      ],
    },
    ...taskStatements,
    {
      sql: `INSERT INTO mobile_change_log (
              work_order_id, entity_type, entity_id, operation, revision, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        'WORK_ORDER',
        id,
        'CREATE',
        1,
        JSON.stringify({ assigned_technician_id: input.assigned_technician_id }),
      ],
    },
  ]

  if (warning) {
    statements.push({
      sql: `INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        `warning:${id}`,
        null,
        warning.code,
        'work_order',
        id,
        JSON.stringify({
          level: 'warning',
          code: warning.code,
          work_order_id: id,
          work_order_type: input.work_order_type,
          candidate_scopes: {
            component_id: input.component_id ?? null,
            emergency_type: input.emergency_type ?? null,
          },
        }),
      ],
    })
  }

  await client.batch(statements, 'write')

  return { workOrder, taskCount: templates.length, warning }
}
