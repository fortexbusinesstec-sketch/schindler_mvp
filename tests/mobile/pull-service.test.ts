import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import { pullChanges, type PullDatabase } from '@/lib/mobile/sync/pull-service'

let client: Client | undefined
let directory: string | undefined

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('mobile pull synchronization', () => {
  it('returns assigned active work orders and only work orders completed in the last 30 days on the initial pull', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'active', { status: 'assigned' })
    await insertOrder(client, 'recent', { status: 'completed', completedAt: '2026-07-10T12:00:00.000Z' })
    await insertOrder(client, 'old', { status: 'completed', completedAt: '2026-06-10T12:00:00.000Z' })
    await insertOrder(client, 'other', { technicianId: 'technician-2', status: 'assigned' })
    await insertChanges(client, ['active', 'recent', 'old', 'other'])

    const response = await pullChanges({ userId: 'technician-1', cursor: 0 }, {
      client,
      now: () => new Date('2026-07-20T12:00:00.000Z'),
    })

    expect(response.work_orders.map((order) => order.id)).toEqual(['active', 'recent'])
    expect(response.deleted_work_order_ids).toEqual([])
    expect(response.cursor).toBe(4)
  })

  it('never serializes a work order belonging to another technician', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'owned')
    await insertOrder(client, 'other', { technicianId: 'technician-2' })
    await insertChanges(client, ['owned', 'other'])

    const response = await pullChanges({ userId: 'technician-1', cursor: 0 }, { client })

    expect(response.work_orders.map((order) => order.id)).toEqual(['owned'])
    expect(JSON.stringify(response)).not.toContain('other')
  })

  it('uses a later cursor to return only changed work orders and advances past unrelated changes', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'changed')
    await insertOrder(client, 'unchanged')
    await insertOrder(client, 'other', { technicianId: 'technician-2' })
    await insertChanges(client, ['unchanged', 'changed', 'other'])

    const response = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client })

    expect(response.work_orders.map((order) => order.id)).toEqual(['changed'])
    expect(response.cursor).toBe(3)
  })

  it('leaves a change committed after its frozen cursor for the next pull', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'late')
    await insertChanges(client, ['late'])
    await client.execute({
      sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [2, 'other', 'WORK_ORDER', 'other', 'UPDATE', 1, '{}'],
    })

    let releaseAfterUpperCursor!: () => void
    const upperCursorRead = new Promise<void>((resolve) => { releaseAfterUpperCursor = resolve })
    let insertedLateChange = false
    const interleavedClient: PullDatabase = {
      execute: async (statement) => {
        const sql = typeof statement === 'string' ? statement : statement.sql
        if (sql === 'SELECT MAX(id) AS id FROM mobile_change_log WHERE id > ?') {
          const result = await client!.execute(statement as { sql: string; args?: never[] })
          releaseAfterUpperCursor()
          return result
        }
        if (!insertedLateChange && sql.includes('FROM work_orders\nJOIN client')) {
          await upperCursorRead
          insertedLateChange = true
          await client!.execute({
            sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
                  VALUES (?, ?, ?, ?, ?, ?, ?)`,
            args: [3, 'late', 'WORK_ORDER', 'late', 'UPDATE', 2, '{"assigned_technician_id":"technician-1"}'],
          })
        }
        return client!.execute(statement as { sql: string; args?: never[] })
      },
    }

    const first = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client: interleavedClient })
    expect(first.cursor).toBe(2)
    expect(first.work_orders).toEqual([])

    const second = await pullChanges({ userId: 'technician-1', cursor: first.cursor }, { client: interleavedClient })
    expect(second.cursor).toBe(3)
    expect(second.work_orders.map((order) => order.id)).toEqual(['late'])
  })

  it('does not emit a tombstone from assignment evidence committed after its frozen cursor', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'reassigned-late', { technicianId: 'technician-2' })
    await client.execute({
      sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [2, 'reassigned-late', 'WORK_ORDER', 'reassigned-late', 'UPDATE', 1, '{}'],
    })

    let releaseAfterUpperCursor!: () => void
    const upperCursorRead = new Promise<void>((resolve) => { releaseAfterUpperCursor = resolve })
    let insertedAssignmentEvidence = false
    const interleavedClient: PullDatabase = {
      execute: async (statement) => {
        const sql = typeof statement === 'string' ? statement : statement.sql
        if (sql === 'SELECT MAX(id) AS id FROM mobile_change_log WHERE id > ?') {
          const result = await client!.execute(statement as { sql: string; args?: never[] })
          releaseAfterUpperCursor()
          return result
        }
        if (!insertedAssignmentEvidence && sql.includes('FROM mobile_change_log AS assignment')) {
          await upperCursorRead
          insertedAssignmentEvidence = true
          await client!.batch([
            {
              sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
              args: [3, 'reassigned-late', 'WORK_ORDER', 'reassigned-late', 'CREATE', 1, '{"assigned_technician_id":"technician-1"}'],
            },
            {
              sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
              args: [4, 'reassigned-late', 'WORK_ORDER', 'reassigned-late', 'REASSIGN', 2, '{"previous_assigned_technician_id":"technician-1","assigned_technician_id":"technician-2"}'],
            },
          ], 'write')
        }
        return client!.execute(statement as { sql: string; args?: never[] })
      },
    }

    const first = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client: interleavedClient })
    expect(first.cursor).toBe(2)
    expect(first.work_orders).toEqual([])
    expect(first.deleted_work_order_ids).toEqual([])
    expect(JSON.stringify(first)).not.toContain('reassigned-late')

    const second = await pullChanges({ userId: 'technician-1', cursor: first.cursor }, { client: interleavedClient })
    expect(second.cursor).toBe(4)
    expect(second.deleted_work_order_ids).toEqual(['reassigned-late'])
  })

  it('serializes a durable cancellation written after the cursor for its assigned technician', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'cancelled', { status: 'cancelled' })
    await insertChanges(client, ['cancelled'])

    const response = await pullChanges({ userId: 'technician-1', cursor: 0 }, { client })

    expect(response.work_orders).toEqual([])
    const update = await client.execute({
      sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [2, 'cancelled', 'WORK_ORDER', 'cancelled', 'CANCEL', 2, '{"status":"cancelled","assigned_technician_id":"technician-1"}'],
    })
    expect(update.rowsAffected).toBe(1)

    const incremental = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client })
    expect(incremental.work_orders.map((order) => ({ id: order.id, status: order.status }))).toEqual([
      { id: 'cancelled', status: 'cancelled' },
    ])
  })

  it('advances through more than SQLite’s bind limit of unrelated changes without leaking them', async () => {
    client = await createPullDatabase()
    await insertUnrelatedChanges(client, 32_767)

    const response = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client })

    expect(response.work_orders).toEqual([])
    expect(response.deleted_work_order_ids).toEqual([])
    expect(response.cursor).toBe(32_768)
  })

  it('includes copied tasks, confirmed responses, materials, and confirmed attachments', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'detailed')
    await insertChanges(client, ['detailed'])
    await client.batch([
      {
        sql: `INSERT INTO work_order_tasks (
          id, work_order_id, title, response_type, required, options_json, requires_photo, photo_category, order_index, template_version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['task-1', 'detailed', 'Inspect brake', 'SINGLE_CHOICE', 1, '["ok","replace"]', 1, 'BEFORE', 2, 1],
      },
      {
        sql: `INSERT INTO work_order_task_responses (
          id, work_order_id, work_order_task_id, device_id, response_json, notes, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ['response-confirmed', 'detailed', 'task-1', 'device-1', '{"value":"ok"}', 'Checked', '2026-07-20T10:00:00.000Z'],
      },
      {
        sql: `INSERT INTO work_order_task_responses (
          id, work_order_id, work_order_task_id, response_json, completed_at
        ) VALUES (?, ?, ?, ?, ?)`,
        args: ['response-pending', 'detailed', 'task-1', '{"value":"replace"}', null],
      },
      {
        sql: `INSERT INTO work_order_materials (
          id, work_order_id, component_id, sap_part_code, action_type, description, quantity, unit, observation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['material-1', 'detailed', 'component-1', 'SAP-9', 'REPLACEMENT', 'Brake shoe', 2, 'ea', 'Worn'],
      },
      {
        sql: `INSERT INTO work_order_attachments (
          id, work_order_id, work_order_task_id, file_url, category, r2_key, content_type, file_size, checksum, confirmed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ['attachment-confirmed', 'detailed', 'task-1', 'https://example.test/photo.jpg', 'BEFORE', 'ot/detailed/photo.jpg', 'image/jpeg', 100, 'abc', '2026-07-20T10:00:00.000Z'],
      },
      {
        sql: `INSERT INTO work_order_attachments (id, work_order_id, file_url, category, confirmed_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: ['attachment-pending', 'detailed', 'https://example.test/pending.jpg', 'BEFORE', null],
      },
    ], 'write')

    const response = await pullChanges({ userId: 'technician-1', cursor: 0 }, { client })
    const order = response.work_orders[0] as typeof response.work_orders[number] & {
      responses: Array<{ id: string; response: unknown }>
      materials: Array<{ id: string; quantity: number }>
      attachments: Array<{ id: string; r2_key: string | null }>
    }

    expect(order.tasks[0]).toMatchObject({ id: 'task-1', template_version: 1 })
    expect(order.tasks).toEqual([{
      id: 'task-1', title: 'Inspect brake', response_type: 'SINGLE_CHOICE', required: true,
      options: ['ok', 'replace'], requires_photo: true, photo_category: 'BEFORE', order_index: 2,
      template_version: 1,
    }])
    expect(order.responses).toEqual([{ id: 'response-confirmed', work_order_task_id: 'task-1', device_id: 'device-1', response: { value: 'ok' }, notes: 'Checked', completed_at: '2026-07-20T10:00:00.000Z' }])
    expect(order.materials).toEqual([{ id: 'material-1', component_id: 'component-1', sap_part_code: 'SAP-9', action_type: 'REPLACEMENT', description: 'Brake shoe', quantity: 2, unit: 'ea', observation: 'Worn' }])
    expect(order.attachments).toEqual([{ id: 'attachment-confirmed', work_order_task_id: 'task-1', file_url: 'https://example.test/photo.jpg', category: 'BEFORE', r2_key: 'ot/detailed/photo.jpg', content_type: 'image/jpeg', file_size: 100, checksum: 'abc', confirmed_at: '2026-07-20T10:00:00.000Z' }])
  })

  it('returns a tombstone when a previously assigned work order is reassigned', async () => {
    client = await createPullDatabase()
    await seedReferenceData(client)
    await insertOrder(client, 'reassigned', { technicianId: 'technician-2' })
    await client.batch([
      { sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
              VALUES (?, ?, ?, ?, ?, ?, ?)`, args: [1, 'reassigned', 'WORK_ORDER', 'reassigned', 'CREATE', 1, '{"assigned_technician_id":"technician-1"}'] },
      { sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
              VALUES (?, ?, ?, ?, ?, ?, ?)`, args: [2, 'reassigned', 'WORK_ORDER', 'reassigned', 'REASSIGN', 2, '{"previous_assigned_technician_id":"technician-1","assigned_technician_id":"technician-2"}'] },
    ], 'write')

    const response = await pullChanges({ userId: 'technician-1', cursor: 1 }, { client })

    expect(response.work_orders).toEqual([])
    expect(response.deleted_work_order_ids).toEqual(['reassigned'])
    expect(response.cursor).toBe(2)
  })
})

async function createPullDatabase(): Promise<Client> {
  directory = await mkdtemp(join(tmpdir(), 'schindler-pull-'))
  const database = createClient({ url: `file:${join(directory, 'pull.db')}` })
  await database.batch([
    'CREATE TABLE client (id TEXT PRIMARY KEY, name TEXT)',
    'CREATE TABLE cost_center (id TEXT PRIMARY KEY, name TEXT, address TEXT)',
    'CREATE TABLE type_equipment (id TEXT PRIMARY KEY, description TEXT)',
    'CREATE TABLE equipment (id TEXT PRIMARY KEY, code_sap_equipment TEXT, type_equipment_id TEXT)',
    'CREATE TABLE components (id TEXT PRIMARY KEY, name TEXT, sap_part_code TEXT)',
    `CREATE TABLE work_orders (
      id TEXT PRIMARY KEY, server_revision INTEGER, status TEXT, review_status TEXT, work_order_type TEXT,
      visit_date_time TEXT, completed_at TEXT, client_id TEXT, cost_center_id TEXT, equipment_id TEXT,
      component_id TEXT, action_type TEXT, assigned_technician_id TEXT
    )`,
    `CREATE TABLE mobile_change_log (
      id INTEGER PRIMARY KEY, work_order_id TEXT, entity_type TEXT, entity_id TEXT, operation TEXT,
      revision INTEGER, payload_json TEXT
    )`,
    `CREATE TABLE work_order_tasks (
      id TEXT PRIMARY KEY, work_order_id TEXT, title TEXT, response_type TEXT, required INTEGER,
      options_json TEXT, requires_photo INTEGER, photo_category TEXT, order_index INTEGER, template_version INTEGER
    )`,
    `CREATE TABLE work_order_task_responses (
      id TEXT PRIMARY KEY, work_order_id TEXT, work_order_task_id TEXT, device_id TEXT, response_json TEXT,
      notes TEXT, completed_at TEXT
    )`,
    `CREATE TABLE work_order_materials (
      id TEXT PRIMARY KEY, work_order_id TEXT, component_id TEXT, sap_part_code TEXT, action_type TEXT,
      description TEXT, quantity REAL, unit TEXT, observation TEXT
    )`,
    `CREATE TABLE work_order_attachments (
      id TEXT PRIMARY KEY, work_order_id TEXT, work_order_task_id TEXT, file_url TEXT, category TEXT,
      r2_key TEXT, content_type TEXT, file_size INTEGER, checksum TEXT, confirmed_at TEXT
    )`,
  ], 'write')
  return database
}

async function seedReferenceData(database: Client): Promise<void> {
  await database.batch([
    { sql: 'INSERT INTO client (id, name) VALUES (?, ?)', args: ['client-1', 'Acme'] },
    { sql: 'INSERT INTO cost_center (id, name, address) VALUES (?, ?, ?)', args: ['cost-center-1', 'Tower', 'Main St 1'] },
    { sql: 'INSERT INTO type_equipment (id, description) VALUES (?, ?)', args: ['type-1', 'Elevator'] },
    { sql: 'INSERT INTO equipment (id, code_sap_equipment, type_equipment_id) VALUES (?, ?, ?)', args: ['equipment-1', 'EQ-1', 'type-1'] },
    { sql: 'INSERT INTO components (id, name, sap_part_code) VALUES (?, ?, ?)', args: ['component-1', 'Brake', 'SAP-1'] },
  ], 'write')
}

async function insertOrder(
  database: Client,
  id: string,
  overrides: { technicianId?: string; status?: string; completedAt?: string | null } = {},
): Promise<void> {
  await database.execute({
    sql: `INSERT INTO work_orders (
      id, server_revision, status, review_status, work_order_type, visit_date_time, completed_at, client_id,
      cost_center_id, equipment_id, component_id, action_type, assigned_technician_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id, 1, overrides.status ?? 'assigned', 'none', 'CORRECTIVE', '2026-07-20T09:00:00.000Z',
      overrides.completedAt ?? null, 'client-1', 'cost-center-1', 'equipment-1', 'component-1', 'REPAIR',
      overrides.technicianId ?? 'technician-1',
    ],
  })
}

async function insertChanges(database: Client, workOrderIds: string[]): Promise<void> {
  await database.batch(workOrderIds.map((workOrderId, index) => ({
    sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [index + 1, workOrderId, 'WORK_ORDER', workOrderId, 'UPDATE', 1, '{}'],
  })), 'write')
}

async function insertUnrelatedChanges(database: Client, count: number): Promise<void> {
  const chunkSize = 500
  for (let offset = 0; offset < count; offset += chunkSize) {
    const size = Math.min(chunkSize, count - offset)
    const values = Array.from({ length: size }, () => '(?, ?, ?, ?, ?, ?, ?)').join(', ')
    const args: Array<number | string> = []
    for (let index = 0; index < size; index++) {
      const id = offset + index + 2
      args.push(id, `other-${id}`, 'WORK_ORDER', `other-${id}`, 'UPDATE', 1, '{}')
    }
    await database.execute({
      sql: `INSERT INTO mobile_change_log (id, work_order_id, entity_type, entity_id, operation, revision, payload_json)
            VALUES ${values}`,
      args,
    })
  }
}
