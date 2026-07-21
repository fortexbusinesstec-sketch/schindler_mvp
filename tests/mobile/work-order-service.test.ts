import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import { createWorkOrder, selectTaskTemplate, type CreateWorkOrderInput } from '@/lib/mobile/orders/work-order-service'

let client: Client | undefined
let directory: string | undefined

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('work order task templates', () => {
  it('selects component templates before emergency and work-order templates', async () => {
    client = await createWorkOrderDatabase()
    await insertTemplates(client, [
      template('component-task', 'COMPONENT', 'component-1'),
      template('emergency-task', 'EMERGENCY_TYPE', 'ELEVATOR_STOPPED'),
      template('fallback-task', 'WORK_ORDER_TYPE', 'CORRECTIVE'),
    ])

    await expect(selectTaskTemplate({
      workOrderType: 'CORRECTIVE',
      componentId: 'component-1',
      emergencyType: 'ELEVATOR_STOPPED',
    }, client)).resolves.toMatchObject([{ id: 'component-task' }])
  })

  it('selects emergency templates before work-order templates', async () => {
    client = await createWorkOrderDatabase()
    await insertTemplates(client, [
      template('emergency-task', 'EMERGENCY_TYPE', 'TRAPPED_PERSONS'),
      template('fallback-task', 'WORK_ORDER_TYPE', 'EMERGENCY'),
    ])

    await expect(selectTaskTemplate({
      workOrderType: 'EMERGENCY',
      emergencyType: 'TRAPPED_PERSONS',
    }, client)).resolves.toMatchObject([{ id: 'emergency-task' }])
  })

  it('falls back to work-order-type templates when no more-specific template exists', async () => {
    client = await createWorkOrderDatabase()
    await insertTemplates(client, [template('fallback-task', 'WORK_ORDER_TYPE', 'CORRECTIVE')])

    await expect(selectTaskTemplate({
      workOrderType: 'CORRECTIVE',
      componentId: 'component-1',
    }, client)).resolves.toMatchObject([{ id: 'fallback-task' }])
  })

  it('creates an immutable task snapshot and stores component, action, revision, and technician change log atomically', async () => {
    client = await createWorkOrderDatabase()
    await insertTemplates(client, [template('component-task', 'COMPONENT', 'component-1', {
      title: 'Check the brake',
      responseType: 'SINGLE_CHOICE',
      options: ['ok', 'replace'],
      requiresPhoto: true,
      photoCategory: 'BEFORE',
      templateVersion: 7,
    })])

    const created = await createWorkOrder(workOrderInput(), {
      client,
      createId: (() => {
        const ids = ['WO-test', 'task-test']
        return () => ids.shift()!
      })(),
    })
    await client.execute({
      sql: `UPDATE task_templates
            SET title = ?, response_type = ?, options_json = ?, requires_photo = ?, photo_category = ?, template_version = ?
            WHERE id = ?`,
      args: ['Changed after creation', 'TEXT', '["changed"]', 0, null, 8, 'component-task'],
    })

    const order = (await client.execute('SELECT component_id, action_type, server_revision FROM work_orders WHERE id = \'WO-test\'')).rows[0]
    const task = (await client.execute('SELECT title, response_type, options_json, requires_photo, photo_category, template_version FROM work_order_tasks WHERE work_order_id = \'WO-test\'')).rows[0]
    const changeLog = (await client.execute('SELECT entity_type, entity_id, operation, revision, payload_json FROM mobile_change_log WHERE work_order_id = \'WO-test\'')).rows[0]

    expect(created.workOrder.id).toBe('WO-test')
    expect(order).toEqual({ component_id: 'component-1', action_type: 'REPLACEMENT', server_revision: 1 })
    expect(task).toEqual({
      title: 'Check the brake',
      response_type: 'SINGLE_CHOICE',
      options_json: '["ok","replace"]',
      requires_photo: 1,
      photo_category: 'BEFORE',
      template_version: 7,
    })
    expect(changeLog).toMatchObject({ entity_type: 'WORK_ORDER', entity_id: 'WO-test', operation: 'CREATE', revision: 1 })
    expect(JSON.parse(changeLog.payload_json as string)).toMatchObject({ assigned_technician_id: 'technician-1' })
  })

  it('seeds default templates when the catalog is empty and snapshots those tasks', async () => {
    client = await createWorkOrderDatabase()

    const created = await createWorkOrder(workOrderInput({
      work_order_type: 'EMERGENCY',
      component_id: undefined,
      action_type: undefined,
      emergency_type: 'OTHER_INCIDENT',
      emergency_justification: 'Trapped call',
      corrective_justification: undefined,
    }), {
      client,
      createId: (() => {
        let n = 0
        return () => {
          n += 1
          return n === 1 ? 'WO-seeded-defaults' : `task-${n}`
        }
      })(),
    })

    const tasks = (await client.execute('SELECT title FROM work_order_tasks WHERE work_order_id = \'WO-seeded-defaults\' ORDER BY order_index')).rows
    const warning = (await client.execute('SELECT id FROM audit_events WHERE entity_id = \'WO-seeded-defaults\'')).rows

    expect(created.taskCount).toBeGreaterThan(0)
    expect(created.warning).toBeNull()
    expect(tasks.length).toBe(created.taskCount)
    expect(warning).toEqual([])
  })

  it('creates no tasks and writes a structured administrative warning when catalog has templates but none apply', async () => {
    client = await createWorkOrderDatabase()
    await insertTemplates(client, [template('corrective-only', 'WORK_ORDER_TYPE', 'CORRECTIVE')])

    await createWorkOrder(workOrderInput({ work_order_type: 'EMERGENCY', component_id: undefined, action_type: undefined, emergency_type: 'OTHER_INCIDENT', emergency_justification: 'Other', corrective_justification: undefined }), {
      client,
      createId: (() => {
        const ids = ['WO-no-template']
        return () => ids.shift()!
      })(),
    })

    const tasks = (await client.execute('SELECT id FROM work_order_tasks WHERE work_order_id = \'WO-no-template\'')).rows
    const warning = (await client.execute('SELECT action, entity_type, entity_id, metadata_json FROM audit_events WHERE entity_id = \'WO-no-template\'')).rows[0]

    expect(tasks).toEqual([])
    expect(warning).toMatchObject({
      action: 'WORK_ORDER_TASK_TEMPLATE_MISSING',
      entity_type: 'work_order',
      entity_id: 'WO-no-template',
    })
    expect(JSON.parse(warning.metadata_json as string)).toMatchObject({
      level: 'warning',
      code: 'WORK_ORDER_TASK_TEMPLATE_MISSING',
      work_order_type: 'EMERGENCY',
    })
  })
})

async function createWorkOrderDatabase(): Promise<Client> {
  directory = await mkdtemp(join(tmpdir(), 'schindler-work-orders-'))
  const database = createClient({ url: `file:${join(directory, 'work-orders.db')}` })
  await database.batch([
    `CREATE TABLE task_templates (
      id TEXT PRIMARY KEY, scope_type TEXT NOT NULL, scope_value TEXT NOT NULL, title TEXT NOT NULL,
      response_type TEXT NOT NULL, required INTEGER NOT NULL, options_json TEXT NOT NULL,
      requires_photo INTEGER NOT NULL, photo_category TEXT, order_index INTEGER NOT NULL,
      template_version INTEGER NOT NULL, priority INTEGER NOT NULL, is_active INTEGER NOT NULL
    )`,
    `CREATE TABLE work_orders (
      id TEXT PRIMARY KEY, work_order_type TEXT NOT NULL, creation_source TEXT NOT NULL, client_id TEXT NOT NULL,
      cost_center_id TEXT NOT NULL, equipment_id TEXT NOT NULL, component_id TEXT, action_type TEXT,
      emergency_type TEXT, emergency_justification TEXT, corrective_justification TEXT, sap_order_id TEXT,
      assigned_technician_id TEXT NOT NULL, status TEXT NOT NULL, issued_by_notes TEXT, visit_date_time TEXT,
      server_revision INTEGER NOT NULL
    )`,
    `CREATE TABLE work_order_tasks (
      id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL, template_id TEXT NOT NULL, title TEXT NOT NULL,
      response_type TEXT NOT NULL, required INTEGER NOT NULL, options_json TEXT NOT NULL,
      requires_photo INTEGER NOT NULL, photo_category TEXT, order_index INTEGER NOT NULL, template_version INTEGER NOT NULL
    )`,
    `CREATE TABLE mobile_change_log (
      id INTEGER PRIMARY KEY, work_order_id TEXT, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
      operation TEXT NOT NULL, revision INTEGER NOT NULL, payload_json TEXT NOT NULL
    )`,
    `CREATE TABLE audit_events (
      id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL,
      entity_id TEXT, metadata_json TEXT NOT NULL
    )`,
  ], 'write')
  return database
}

async function insertTemplates(database: Client, templates: ReturnType<typeof template>[]) {
  await database.batch(templates.map((item) => ({
    sql: `INSERT INTO task_templates (
      id, scope_type, scope_value, title, response_type, required, options_json, requires_photo,
      photo_category, order_index, template_version, priority, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      item.id, item.scopeType, item.scopeValue, item.title, item.responseType, item.required ? 1 : 0,
      JSON.stringify(item.options), item.requiresPhoto ? 1 : 0, item.photoCategory, item.orderIndex,
      item.templateVersion, item.priority, 1,
    ],
  })), 'write')
}

function template(id: string, scopeType: string, scopeValue: string, overrides: Partial<{
  title: string
  responseType: string
  options: string[]
  requiresPhoto: boolean
  photoCategory: string | null
  templateVersion: number
}> = {}) {
  return {
    id,
    scopeType,
    scopeValue,
    title: overrides.title ?? id,
    responseType: overrides.responseType ?? 'TEXT',
    required: false,
    options: overrides.options ?? [],
    requiresPhoto: overrides.requiresPhoto ?? false,
    photoCategory: overrides.photoCategory ?? null,
    orderIndex: 0,
    templateVersion: overrides.templateVersion ?? 1,
    priority: 0,
  }
}

function workOrderInput(overrides: Partial<CreateWorkOrderInput> = {}): CreateWorkOrderInput {
  return {
    work_order_type: 'CORRECTIVE' as const,
    creation_source: 'AHEAD' as const,
    client_id: 'client-1',
    cost_center_id: 'cost-center-1',
    equipment_id: 'equipment-1',
    component_id: 'component-1',
    action_type: 'REPLACEMENT',
    emergency_type: null,
    emergency_justification: null,
    corrective_justification: 'The brake is worn',
    sap_order_id: 'SAP-1',
    assigned_technician_id: 'technician-1',
    status: 'pending' as const,
    issued_by_notes: null,
    visit_date_time: '2026-07-20T12:00:00.000Z',
    ...overrides,
  }
}
