import type { Client } from '@libsql/client'

import { db } from '@/lib/db'
import type { MobileWorkOrderPayload } from '@/lib/mobile/contracts'

type QueryResult = { rows: Array<Record<string, unknown>> }

export interface PullDatabase {
  execute(statement: string | { sql: string; args?: unknown[] }): Promise<QueryResult>
}

export interface PullResponse {
  cursor: number
  server_time: string
  work_orders: MobilePullWorkOrderPayload[]
  deleted_work_order_ids: string[]
}

export interface MobilePullWorkOrderPayload extends MobileWorkOrderPayload {
  responses: Array<{
    id: string
    work_order_task_id: string
    device_id: string | null
    response: unknown
    notes: string | null
    completed_at: string
  }>
  materials: Array<{
    id: string
    component_id: string | null
    sap_part_code: string | null
    action_type: string | null
    description: string
    quantity: number
    unit: string | null
    observation: string | null
  }>
  attachments: Array<{
    id: string
    work_order_task_id: string | null
    file_url: string
    category: string | null
    r2_key: string | null
    content_type: string | null
    file_size: number | null
    checksum: string | null
    confirmed_at: string
  }>
}

export interface PullChangesInput {
  userId: string
  cursor: number
}

export interface PullChangesOptions {
  client?: PullDatabase
  now?: () => Date
}

const ACTIVE_STATUSES = ['pending', 'assigned', 'in_progress'] as const
const BIND_CHUNK_SIZE = 500

export async function pullChanges(
  input: PullChangesInput,
  options: PullChangesOptions = {},
): Promise<PullResponse> {
  const client = options.client ?? (db as Pick<Client, 'execute'>)
  const now = options.now?.() ?? new Date()
  const serverTime = now.toISOString()
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()

  if (input.cursor === 0) {
    const cursor = await maximumChangeId(client, input.cursor)
    const orders = await initialWorkOrders(client, input.userId, cutoff)
    return {
      cursor,
      server_time: serverTime,
      work_orders: await serializeOrders(client, orders),
      deleted_work_order_ids: [],
    }
  }

  const upperCursor = await maximumChangeIdSince(client, input.cursor)
  const [orders, deletedWorkOrderIds] = await Promise.all([
    incrementalWorkOrders(client, input.userId, input.cursor, upperCursor),
    reassignedWorkOrderIds(client, input.userId, input.cursor, upperCursor),
  ])

  return {
    cursor: upperCursor,
    server_time: serverTime,
    work_orders: await serializeOrders(client, orders),
    deleted_work_order_ids: deletedWorkOrderIds,
  }
}

async function initialWorkOrders(client: PullDatabase, userId: string, cutoff: string): Promise<Array<Record<string, unknown>>> {
  return (await client.execute({
    sql: `${workOrderSelect}
          WHERE work_orders.assigned_technician_id = ?
            AND (
              work_orders.status IN (?, ?, ?)
              OR (work_orders.status = 'completed' AND work_orders.completed_at >= ?)
            )
          ORDER BY work_orders.id`,
    args: [userId, ...ACTIVE_STATUSES, cutoff],
  })).rows
}

async function incrementalWorkOrders(
  client: PullDatabase,
  userId: string,
  cursor: number,
  upperCursor: number,
): Promise<Array<Record<string, unknown>>> {
  return (await client.execute({
    sql: `${workOrderSelect}
          WHERE work_orders.assigned_technician_id = ?
            AND EXISTS (
              SELECT 1
              FROM mobile_change_log AS changed
              WHERE changed.work_order_id = work_orders.id
                AND changed.id > ?
                AND changed.id <= ?
            )
          ORDER BY work_orders.id`,
    args: [userId, cursor, upperCursor],
  })).rows
}

const workOrderSelect = `SELECT
  work_orders.id,
  work_orders.server_revision,
  work_orders.status,
  work_orders.review_status,
  work_orders.work_order_type,
  work_orders.visit_date_time,
  client.id AS client_id,
  client.name AS client_name,
  cost_center.id AS cost_center_id,
  cost_center.name AS cost_center_name,
  cost_center.address AS cost_center_address,
  equipment.id AS equipment_id,
  equipment.code_sap_equipment AS equipment_code,
  type_equipment.description AS equipment_type,
  components.id AS component_id,
  components.name AS component_name,
  components.sap_part_code AS component_sap_part_code,
  work_orders.action_type
FROM work_orders
JOIN client ON client.id = work_orders.client_id
JOIN cost_center ON cost_center.id = work_orders.cost_center_id
JOIN equipment ON equipment.id = work_orders.equipment_id
LEFT JOIN type_equipment ON type_equipment.id = equipment.type_equipment_id
LEFT JOIN components ON components.id = work_orders.component_id`

async function maximumChangeId(client: PullDatabase, fallback: number): Promise<number> {
  const row = (await client.execute('SELECT MAX(id) AS id FROM mobile_change_log')).rows[0]
  return row ? nullableInteger(row.id) ?? fallback : fallback
}

async function maximumChangeIdSince(client: PullDatabase, cursor: number): Promise<number> {
  const row = (await client.execute({
    sql: 'SELECT MAX(id) AS id FROM mobile_change_log WHERE id > ?',
    args: [cursor],
  })).rows[0]
  return row ? nullableInteger(row.id) ?? cursor : cursor
}

async function reassignedWorkOrderIds(
  client: PullDatabase,
  userId: string,
  cursor: number,
  upperCursor: number,
): Promise<string[]> {
  const rows = (await client.execute({
    sql: `SELECT assignment.work_order_id, assignment.payload_json
          FROM mobile_change_log AS assignment
          WHERE assignment.work_order_id IS NOT NULL
            AND assignment.id <= ?
            AND assignment.payload_json LIKE '%' || ? || '%'
            AND EXISTS (
              SELECT 1
              FROM mobile_change_log AS changed
              WHERE changed.work_order_id = assignment.work_order_id
                AND changed.id > ?
                AND changed.id <= ?
            )
            AND NOT EXISTS (
              SELECT 1
              FROM work_orders
              WHERE work_orders.id = assignment.work_order_id
                AND work_orders.assigned_technician_id = ?
            )
          ORDER BY assignment.work_order_id, assignment.id`,
    args: [upperCursor, userId, cursor, upperCursor, userId],
  })).rows
  return uniqueStrings(rows
    .filter((row) => wasAssignedTo(row.payload_json, userId))
    .map((row) => nullableString(row.work_order_id)))
}

function wasAssignedTo(payloadJson: unknown, userId: string): boolean {
  if (typeof payloadJson !== 'string') return false
  try {
    const payload: unknown = JSON.parse(payloadJson)
    if (!isRecord(payload)) return false
    return payload.assigned_technician_id === userId ||
      payload.previous_assigned_technician_id === userId ||
      payload.assignedTechnicianId === userId ||
      payload.previousAssignedTechnicianId === userId
  } catch {
    return false
  }
}

async function serializeOrders(
  client: PullDatabase,
  orderRows: Array<Record<string, unknown>>,
): Promise<MobilePullWorkOrderPayload[]> {
  const orders = orderRows.map(toWorkOrder)
  const byId = new Map(orders.map((order) => [order.id, order]))
  const ids = orders.map((order) => order.id)
  if (ids.length === 0) return orders

  for (const idsChunk of chunks(ids, BIND_CHUNK_SIZE)) {
    await serializeOrderChildren(client, byId, idsChunk)
  }

  return orders
}

async function serializeOrderChildren(
  client: PullDatabase,
  byId: Map<string, MobilePullWorkOrderPayload>,
  ids: string[],
): Promise<void> {
  const placeholders = ids.map(() => '?').join(', ')
  const [taskResult, responseResult, materialResult, attachmentResult] = await Promise.all([
    client.execute({
      sql: `SELECT id, work_order_id, title, response_type, required, options_json, requires_photo, photo_category, order_index, template_version
            FROM work_order_tasks
            WHERE work_order_id IN (${placeholders})
            ORDER BY work_order_id, order_index, id`,
      args: ids,
    }),
    client.execute({
      sql: `SELECT id, work_order_id, work_order_task_id, device_id, response_json, notes, completed_at
            FROM work_order_task_responses
            WHERE work_order_id IN (${placeholders})
              AND completed_at IS NOT NULL
            ORDER BY work_order_id, completed_at, id`,
      args: ids,
    }),
    client.execute({
      sql: `SELECT id, work_order_id, component_id, sap_part_code, action_type, description, quantity, unit, observation
            FROM work_order_materials
            WHERE work_order_id IN (${placeholders})
            ORDER BY work_order_id, id`,
      args: ids,
    }),
    client.execute({
      sql: `SELECT id, work_order_id, work_order_task_id, file_url, category, r2_key, content_type, file_size, checksum, confirmed_at
            FROM work_order_attachments
            WHERE work_order_id IN (${placeholders})
              AND confirmed_at IS NOT NULL
            ORDER BY work_order_id, confirmed_at, id`,
      args: ids,
    }),
  ])

  for (const row of taskResult.rows) {
    const order = byId.get(requiredString(row.work_order_id, 'work_order_tasks.work_order_id'))
    if (!order) continue
    order.tasks.push({
      id: requiredString(row.id, 'work_order_tasks.id'),
      title: requiredString(row.title, 'work_order_tasks.title'),
      response_type: responseType(row.response_type),
      required: truthy(row.required),
      options: stringArray(row.options_json),
      requires_photo: truthy(row.requires_photo),
      photo_category: photoCategory(row.photo_category),
      order_index: requiredInteger(row.order_index, 'work_order_tasks.order_index'),
      template_version: requiredInteger(row.template_version, 'work_order_tasks.template_version'),
    })
  }

  for (const row of responseResult.rows) {
    const order = byId.get(requiredString(row.work_order_id, 'work_order_task_responses.work_order_id'))
    if (!order) continue
    order.responses.push({
      id: requiredString(row.id, 'work_order_task_responses.id'),
      work_order_task_id: requiredString(row.work_order_task_id, 'work_order_task_responses.work_order_task_id'),
      device_id: nullableString(row.device_id),
      response: jsonValue(row.response_json),
      notes: nullableString(row.notes),
      completed_at: requiredString(row.completed_at, 'work_order_task_responses.completed_at'),
    })
  }

  for (const row of materialResult.rows) {
    const order = byId.get(requiredString(row.work_order_id, 'work_order_materials.work_order_id'))
    if (!order) continue
    order.materials.push({
      id: requiredString(row.id, 'work_order_materials.id'),
      component_id: nullableString(row.component_id),
      sap_part_code: nullableString(row.sap_part_code),
      action_type: nullableString(row.action_type),
      description: requiredString(row.description, 'work_order_materials.description'),
      quantity: requiredNumber(row.quantity, 'work_order_materials.quantity'),
      unit: nullableString(row.unit),
      observation: nullableString(row.observation),
    })
  }

  for (const row of attachmentResult.rows) {
    const order = byId.get(requiredString(row.work_order_id, 'work_order_attachments.work_order_id'))
    if (!order) continue
    order.attachments.push({
      id: requiredString(row.id, 'work_order_attachments.id'),
      work_order_task_id: nullableString(row.work_order_task_id),
      file_url: requiredString(row.file_url, 'work_order_attachments.file_url'),
      category: nullableString(row.category),
      r2_key: nullableString(row.r2_key),
      content_type: nullableString(row.content_type),
      file_size: nullableInteger(row.file_size),
      checksum: nullableString(row.checksum),
      confirmed_at: requiredString(row.confirmed_at, 'work_order_attachments.confirmed_at'),
    })
  }

}

function toWorkOrder(row: Record<string, unknown>): MobilePullWorkOrderPayload {
  return {
    id: requiredString(row.id, 'work_orders.id'),
    server_revision: requiredInteger(row.server_revision, 'work_orders.server_revision'),
    status: requiredString(row.status, 'work_orders.status'),
    review_status: reviewStatus(row.review_status),
    work_order_type: workOrderType(row.work_order_type),
    visit_date_time: nullableString(row.visit_date_time),
    client: { id: requiredString(row.client_id, 'client.id'), name: requiredString(row.client_name, 'client.name') },
    cost_center: {
      id: requiredString(row.cost_center_id, 'cost_center.id'),
      name: requiredString(row.cost_center_name, 'cost_center.name'),
      address: requiredString(row.cost_center_address, 'cost_center.address'),
    },
    equipment: {
      id: requiredString(row.equipment_id, 'equipment.id'),
      code: requiredString(row.equipment_code, 'equipment.code_sap_equipment'),
      type: nullableString(row.equipment_type),
    },
    component: row.component_id === null || row.component_id === undefined ? null : {
      id: requiredString(row.component_id, 'components.id'),
      name: requiredString(row.component_name, 'components.name'),
      sap_part_code: nullableString(row.component_sap_part_code),
    },
    action_type: actionType(row.action_type),
    tasks: [],
    responses: [],
    materials: [],
    attachments: [],
  }
}

function uniqueStrings(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => value !== null))]
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size))
  }
  return result
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Expected ${field} to be a string`)
  return value
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function requiredInteger(value: unknown, field: string): number {
  const result = nullableInteger(value)
  if (result === null) throw new Error(`Expected ${field} to be an integer`)
  return result
}

function nullableInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) {
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) ? parsed : null
  }
  return null
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  throw new Error(`Expected ${field} to be a number`)
}

function truthy(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function stringArray(value: unknown): string[] {
  if (typeof value !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string') ? parsed : []
  } catch {
    return []
  }
}

function jsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function responseType(value: unknown): MobileWorkOrderPayload['tasks'][number]['response_type'] {
  if (value === 'BOOLEAN' || value === 'TEXT' || value === 'NUMBER' || value === 'SINGLE_CHOICE') return value
  throw new Error('Invalid work_order_tasks.response_type')
}

function photoCategory(value: unknown): MobileWorkOrderPayload['tasks'][number]['photo_category'] {
  if (value === null || value === undefined || value === 'BEFORE' || value === 'DURING' || value === 'AFTER' || value === 'EMERGENCY_EVIDENCE') return value ?? null
  throw new Error('Invalid work_order_tasks.photo_category')
}

function reviewStatus(value: unknown): MobileWorkOrderPayload['review_status'] {
  if (value === 'none' || value === 'pending' || value === 'resolved') return value
  throw new Error('Invalid work_orders.review_status')
}

function workOrderType(value: unknown): MobileWorkOrderPayload['work_order_type'] {
  if (value === 'CORRECTIVE' || value === 'EMERGENCY') return value
  throw new Error('Invalid work_orders.work_order_type')
}

function actionType(value: unknown): MobileWorkOrderPayload['action_type'] {
  if (value === null || value === undefined || value === 'REPLACEMENT' || value === 'REPAIR' || value === 'SUPPLY') return value ?? null
  throw new Error('Invalid work_orders.action_type')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
