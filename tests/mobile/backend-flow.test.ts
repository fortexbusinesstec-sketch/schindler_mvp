import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import { AuthService } from '@/lib/mobile/auth/auth-service'
import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'
import type { MobileMutation, MutationType } from '@/lib/mobile/contracts'
import { hashPassword, isPasswordHash } from '@/lib/mobile/security/passwords'
import { hashToken } from '@/lib/mobile/security/tokens'
import { pullChanges } from '@/lib/mobile/sync/pull-service'
import { pushMutations } from '@/lib/mobile/sync/push-service'
import { confirmUpload, prepareUpload, type PreparedUpload, type UploadStorage } from '@/lib/mobile/uploads/upload-service'

let client: Client | undefined
let directory: string | undefined

const technician = { id: 'technician-1', email: 'ada@example.test', password: 'mobile-password', deviceId: 'iphone-15' }
const otherTechnician = { id: 'technician-2', email: 'grace@example.test', password: 'other-mobile-password' }
const initialTime = new Date('2026-07-20T12:00:00.000Z')
const completedAt = '2026-07-20T15:00:00.000Z'

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('mobile backend end-to-end flow', () => {
  it('syncs one hashed technician session through prepared R2 evidence, completion, replay, and incremental pull', async () => {
    client = await createDatabase()
    await seed(client)
    const storage = fakeR2()
    const auth = new AuthService(new SqlSessionRepository(client), { now: () => new Date(initialTime) })

    const login = await auth.login({ email: technician.email, password: technician.password, deviceId: technician.deviceId })
    expect(login.technician).toEqual({ id: technician.id, full_name: 'Ada Technician', email: technician.email })
    const user = await row(client, 'SELECT password FROM users WHERE id = ?', [technician.id])
    expect(user).toMatchObject({ password: expect.any(String) })
    const persistedPassword = String(user?.password)
    expect(isPasswordHash(persistedPassword)).toBe(true)
    expect(persistedPassword).not.toBe(technician.password)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_sessions WHERE token_hash IN (?, ?)', [hashToken(login.access_token), hashToken(login.refresh_token)])).toBe(2)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_sessions WHERE token_hash IN (?, ?)', [login.access_token, login.refresh_token])).toBe(0)

    const initialPull = await pullChanges({ userId: technician.id, cursor: 0 }, { client, now: () => new Date(initialTime) })
    expect(initialPull.work_orders).toHaveLength(1)
    expect(initialPull.work_orders[0]).toMatchObject({
      id: 'order-1', server_revision: 1,
      component: { id: 'component-1', name: 'Brake', sap_part_code: 'SAP-1' }, action_type: 'REPAIR',
      tasks: [{ id: 'task-1', title: 'Inspect brake', requires_photo: true, photo_category: 'AFTER' }],
    })
    expect(JSON.stringify(initialPull)).not.toContain('other-order')
    expect(JSON.stringify(initialPull)).not.toContain('Other technician private task')
    await client.batch([
      { sql: 'UPDATE work_orders SET status = ?, server_revision = ? WHERE id = ?', args: ['in_progress', 2, 'other-order'] },
      {
        sql: `INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: ['other-order', 'WORK_ORDER', 'other-order', 'UPDATE', 2, JSON.stringify({ assigned_technician_id: otherTechnician.id, status: 'in_progress' })],
      },
    ], 'write')

    const photo = await prepareUpload({
      userId: technician.id, deviceId: technician.deviceId, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER',
      kind: 'PHOTO', contentType: 'image/png', fileSize: 144, checksum: 'photo-checksum',
    }, uploadRuntime(storage))
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
    await expect(confirmUpload({ userId: technician.id, deviceId: technician.deviceId, workOrderId: 'order-1', uploadId: photo.upload_id }, uploadRuntime(storage)))
      .rejects.toMatchObject({ message: 'Uploaded object was not found' })
    expect(() => storage.put({ method: 'GET', uploadUrl: photo.upload_url, headers: photo.required_headers, contentLength: 144, checksum: 'photo-checksum' }))
      .toThrow('Fake R2 accepts PUT uploads only')
    storage.put({ method: photo.method, uploadUrl: photo.upload_url, headers: photo.required_headers, contentLength: 144, checksum: 'photo-checksum' })
    await expect(confirmUpload({ userId: technician.id, deviceId: technician.deviceId, workOrderId: 'order-1', uploadId: photo.upload_id }, uploadRuntime(storage)))
      .resolves.toMatchObject({ kind: 'PHOTO', attachment_id: expect.any(String) })

    const signature = await prepareUpload({
      userId: technician.id, deviceId: technician.deviceId, workOrderId: 'order-1', taskId: null, category: null,
      kind: 'SIGNATURE', contentType: 'image/png', fileSize: 200,
    }, uploadRuntime(storage))
    storage.put({ method: signature.method, uploadUrl: signature.upload_url, headers: signature.required_headers, contentLength: 200, checksum: null })
    await expect(confirmUpload({ userId: technician.id, deviceId: technician.deviceId, workOrderId: 'order-1', uploadId: signature.upload_id }, uploadRuntime(storage)))
      .resolves.toMatchObject({ kind: 'SIGNATURE', signature_id: expect.any(String) })

    const batch = [
      mutation('1', 'START_ORDER', 1, { latitude: -12.0464, longitude: -77.0428, accuracy_meters: 8 }),
      mutation('2', 'SAVE_RESPONSE', 2, { task_id: 'task-1', response: 'done', notes: 'Brake inspected', task_template_version: 1 }),
      mutation('3', 'ADD_MATERIAL', 3, { material_id: 'material-1', description: 'Brake shoe', quantity: 2, unit: 'ea' }),
      mutation('4', 'SAVE_SIGNATURE', 4, { upload_id: signature.upload_id, signer_name: 'Client', signer_title: 'Supervisor' }),
      mutation('5', 'COMPLETE_ORDER', 5, {}),
    ]
    batch[4].occurred_at = completedAt

    const applied = await pushMutations({ userId: technician.id, deviceId: technician.deviceId, mutations: batch }, { client })
    expect(applied.map((result) => result.status)).toEqual(['applied', 'applied', 'applied', 'applied', 'applied'])
    expect(await row(client, 'SELECT status, completed_at, server_revision FROM work_orders WHERE id = ?', ['order-1']))
      .toEqual({ status: 'completed', completed_at: completedAt, server_revision: 6 })
    const replay = await pushMutations({ userId: technician.id, deviceId: technician.deviceId, mutations: batch }, { client })
    expect(replay.map((result) => result.status)).toEqual(['duplicate', 'duplicate', 'duplicate', 'duplicate', 'duplicate'])
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM processed_mutations WHERE user_id = ?', [technician.id])).toBe(batch.length)
    expect(await row(client, 'SELECT status, completed_at, server_revision FROM work_orders WHERE id = ?', ['order-1']))
      .toEqual({ status: 'completed', completed_at: completedAt, server_revision: 6 })
    expect(await expectCardinality(client, 'work_order_task_responses')).toBe(1)
    expect(await expectCardinality(client, 'work_order_materials')).toBe(1)
    expect(await expectCardinality(client, 'work_order_attachments')).toBe(1)
    expect(await expectCardinality(client, 'work_order_signatures')).toBe(1)

    const finalPull = await pullChanges({ userId: technician.id, cursor: initialPull.cursor }, { client, now: () => new Date(completedAt) })
    expect(finalPull.work_orders).toHaveLength(1)
    expect(finalPull.work_orders[0]).toMatchObject({
      id: 'order-1', status: 'completed', server_revision: 6,
      responses: [{ work_order_task_id: 'task-1', response: 'done' }],
      materials: [{ description: 'Brake shoe', quantity: 2, unit: 'ea' }],
      attachments: [{ work_order_task_id: 'task-1', category: 'AFTER', confirmed_at: initialTime.toISOString() }],
    })
    expect(finalPull.work_orders[0].responses).toHaveLength(1)
    expect(finalPull.work_orders[0].materials).toHaveLength(1)
    expect(finalPull.work_orders[0].attachments).toHaveLength(1)
    expect(finalPull.cursor).toBeGreaterThan(initialPull.cursor)
    expect(JSON.stringify(finalPull)).not.toContain('other-order')
    expect(JSON.stringify(finalPull)).not.toContain('Other technician private task')
  })

  it('records a reassignment conflict instead of applying an offline mutation from the previous technician', async () => {
    client = await createDatabase()
    await seed(client)
    await client.batch([
      { sql: 'UPDATE work_orders SET assigned_technician_id = ?, server_revision = ? WHERE id = ?', args: ['technician-2', 2, 'order-1'] },
      {
        sql: `INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: ['order-1', 'WORK_ORDER', 'order-1', 'REASSIGN', 2, JSON.stringify({ previous_assigned_technician_id: technician.id, assigned_technician_id: 'technician-2' })],
      },
    ], 'write')

    const [result] = await pushMutations({
      userId: technician.id, deviceId: technician.deviceId,
      mutations: [mutation('9', 'START_ORDER', 1, { latitude: 1, longitude: 2 })],
    }, { client })

    expect(result).toMatchObject({ status: 'conflict', message: 'Work order assignment changed', server_revision: 3 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_conflicts WHERE work_order_id = ?', ['order-1'])).toBe(1)
    expect(JSON.parse(String((await row(client, 'SELECT conflict_json FROM work_order_conflicts WHERE work_order_id = ?', ['order-1']))?.conflict_json)))
      .toMatchObject({ type: 'START_ORDER', payload: { latitude: 1, longitude: 2 } })
  })
})

function mutation(id: string, type: MutationType, base_revision: number, payload: Record<string, unknown>): MobileMutation {
  return {
    mutation_id: `00000000-0000-4000-8000-00000000000${id}`,
    work_order_id: 'order-1', base_revision, type, occurred_at: '2026-07-20T14:00:00.000Z', payload,
  }
}

function uploadRuntime(storage: UploadStorage) {
  return { client: client!, storage, now: () => new Date(initialTime) }
}

type FakeR2Put = {
  method: string
  uploadUrl: string
  headers: PreparedUpload['required_headers']
  contentLength: number
  checksum: string | null
}

type FakeR2 = UploadStorage & { put(input: FakeR2Put): void }

function fakeR2(): FakeR2 {
  const declarations = new Map<string, { key: string; contentType: string; contentLength: number; checksum: string | null }>()
  const uploadedObjects = new Map<string, { contentType: string; contentLength: number; checksum: string | null }>()
  const storage: FakeR2 = {
    bucket: 'fake-r2',
    presignPut: vi.fn(async ({ key, contentType, contentLength, checksum }) => {
      const uploadUrl = `https://fake-r2.test/${key}`
      declarations.set(uploadUrl, { key, contentType, contentLength, checksum: checksum ?? null })
      return uploadUrl
    }),
    headObject: vi.fn(async ({ key, bucket }) => {
      const object = uploadedObjects.get(key)
      if (!object) {
        const missing = new Error('Object missing')
        missing.name = 'NotFound'
        throw missing
      }
      return { key, bucket, ...object }
    }),
    publicUrl: (key) => `https://cdn.fake-r2.test/${key}`,
    deleteObject: vi.fn(async () => undefined),
    put(input) {
      if (input.method !== 'PUT') throw new Error('Fake R2 accepts PUT uploads only')
      const declaration = declarations.get(input.uploadUrl)
      if (!declaration) throw new Error('Fake R2 upload URL was not presigned')
      if (input.headers['Content-Type'] !== declaration.contentType) throw new Error('Fake R2 Content-Type does not match the prepared upload')
      if ((input.headers['x-amz-checksum-sha256'] ?? null) !== declaration.checksum) throw new Error('Fake R2 checksum header does not match the prepared upload')
      if (input.contentLength !== declaration.contentLength) throw new Error('Fake R2 content length does not match the prepared upload')
      if (input.checksum !== declaration.checksum) throw new Error('Fake R2 object checksum does not match the prepared upload')
      uploadedObjects.set(declaration.key, {
        contentType: declaration.contentType,
        contentLength: declaration.contentLength,
        checksum: declaration.checksum,
      })
    },
  }
  return storage
}

async function createDatabase(): Promise<Client> {
  directory = await mkdtemp(join(tmpdir(), 'schindler-backend-flow-'))
  const database = createClient({ url: `file:${join(directory, 'backend-flow.db')}` })
  await database.batch([
    'CREATE TABLE users (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL, password TEXT, is_active INTEGER NOT NULL)',
    'CREATE TABLE mobile_sessions (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, user_id TEXT NOT NULL, device_id TEXT, expires_at TEXT NOT NULL, revoked_at TEXT, last_used_at TEXT)',
    'CREATE TABLE client (id TEXT PRIMARY KEY, name TEXT)',
    'CREATE TABLE cost_center (id TEXT PRIMARY KEY, name TEXT, address TEXT)',
    'CREATE TABLE type_equipment (id TEXT PRIMARY KEY, description TEXT)',
    'CREATE TABLE equipment (id TEXT PRIMARY KEY, code_sap_equipment TEXT, type_equipment_id TEXT)',
    'CREATE TABLE components (id TEXT PRIMARY KEY, name TEXT, sap_part_code TEXT)',
    `CREATE TABLE work_orders (
      id TEXT PRIMARY KEY, assigned_technician_id TEXT NOT NULL, status TEXT NOT NULL, server_revision INTEGER NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'none', started_at TEXT, completed_at TEXT, geolocation TEXT, updated_at TEXT,
      work_order_type TEXT NOT NULL, visit_date_time TEXT, client_id TEXT NOT NULL, cost_center_id TEXT NOT NULL,
      equipment_id TEXT NOT NULL, component_id TEXT, action_type TEXT
    )`,
    'CREATE TABLE processed_mutations (id TEXT PRIMARY KEY, mutation_id TEXT NOT NULL, user_id TEXT NOT NULL, processed_at TEXT, response_json TEXT, UNIQUE (user_id, mutation_id))',
    'CREATE TABLE work_order_conflicts (id TEXT PRIMARY KEY, work_order_id TEXT, mutation_id TEXT, client_revision INTEGER, server_revision INTEGER, conflict_json TEXT, resolved_at TEXT, created_at TEXT)',
    'CREATE TABLE mobile_change_log (id INTEGER PRIMARY KEY AUTOINCREMENT, work_order_id TEXT, entity_type TEXT, entity_id TEXT, operation TEXT, revision INTEGER, payload_json TEXT)',
    'CREATE TABLE mobile_sync_locks (lock_key TEXT PRIMARY KEY, lease_id TEXT NOT NULL, expires_at TEXT NOT NULL)',
    'CREATE TABLE work_order_tasks (id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL, title TEXT NOT NULL, response_type TEXT NOT NULL, required INTEGER NOT NULL, options_json TEXT, requires_photo INTEGER NOT NULL, photo_category TEXT, order_index INTEGER NOT NULL, template_version INTEGER NOT NULL)',
    'CREATE TABLE work_order_task_responses (id TEXT PRIMARY KEY, work_order_id TEXT, work_order_task_id TEXT, device_id TEXT, response_json TEXT, notes TEXT, completed_at TEXT)',
    'CREATE TABLE work_order_materials (id TEXT PRIMARY KEY, work_order_id TEXT, component_id TEXT, sap_part_code TEXT, action_type TEXT, description TEXT, quantity REAL, unit TEXT, observation TEXT)',
    'CREATE TABLE work_order_attachments (id TEXT PRIMARY KEY, work_order_id TEXT, work_order_task_id TEXT, file_url TEXT, category TEXT, r2_key TEXT, content_type TEXT, file_size INTEGER, checksum TEXT, confirmed_at TEXT)',
    'CREATE TABLE work_order_signatures (id TEXT PRIMARY KEY, work_order_id TEXT UNIQUE, signer_name TEXT, signer_title TEXT, r2_key TEXT, signed_at TEXT, confirmed_at TEXT)',
    `CREATE TABLE mobile_uploads (
      id TEXT PRIMARY KEY, user_id TEXT, device_id TEXT, work_order_id TEXT, work_order_task_id TEXT,
      upload_token_hash TEXT NOT NULL UNIQUE, r2_key TEXT NOT NULL, content_type TEXT NOT NULL, file_size INTEGER NOT NULL,
      checksum TEXT, upload_kind TEXT NOT NULL, category TEXT, destination_entity_type TEXT NOT NULL,
      destination_entity_id TEXT, expires_at TEXT NOT NULL, completed_at TEXT, confirmed_at TEXT
    )`,
  ], 'write')
  return database
}

async function seed(database: Client): Promise<void> {
  await database.batch([
    { sql: 'INSERT INTO users (id, full_name, email, role, password, is_active) VALUES (?, ?, ?, ?, ?, ?)', args: [technician.id, 'Ada Technician', technician.email, 'TECHNICIAN', await hashPassword(technician.password), 1] },
    { sql: 'INSERT INTO users (id, full_name, email, role, password, is_active) VALUES (?, ?, ?, ?, ?, ?)', args: [otherTechnician.id, 'Grace Technician', otherTechnician.email, 'TECHNICIAN', await hashPassword(otherTechnician.password), 1] },
    { sql: 'INSERT INTO client (id, name) VALUES (?, ?)', args: ['client-1', 'Acme'] },
    { sql: 'INSERT INTO cost_center (id, name, address) VALUES (?, ?, ?)', args: ['cost-center-1', 'Tower', 'Main St 1'] },
    { sql: 'INSERT INTO type_equipment (id, description) VALUES (?, ?)', args: ['type-1', 'Elevator'] },
    { sql: 'INSERT INTO equipment (id, code_sap_equipment, type_equipment_id) VALUES (?, ?, ?)', args: ['equipment-1', 'EQ-1', 'type-1'] },
    { sql: 'INSERT INTO components (id, name, sap_part_code) VALUES (?, ?, ?)', args: ['component-1', 'Brake', 'SAP-1'] },
    { sql: `INSERT INTO work_orders (id, assigned_technician_id, status, server_revision, review_status, work_order_type, visit_date_time, client_id, cost_center_id, equipment_id, component_id, action_type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, args: ['order-1', technician.id, 'assigned', 1, 'none', 'CORRECTIVE', '2026-07-20T09:00:00.000Z', 'client-1', 'cost-center-1', 'equipment-1', 'component-1', 'REPAIR'] },
    { sql: `INSERT INTO work_orders (id, assigned_technician_id, status, server_revision, review_status, work_order_type, visit_date_time, client_id, cost_center_id, equipment_id, component_id, action_type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, args: ['other-order', otherTechnician.id, 'assigned', 1, 'none', 'CORRECTIVE', '2026-07-20T09:00:00.000Z', 'client-1', 'cost-center-1', 'equipment-1', 'component-1', 'REPAIR'] },
    { sql: 'INSERT INTO work_order_tasks (id, work_order_id, title, response_type, required, options_json, requires_photo, photo_category, order_index, template_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['task-1', 'order-1', 'Inspect brake', 'TEXT', 1, '[]', 1, 'AFTER', 1, 1] },
    { sql: 'INSERT INTO work_order_tasks (id, work_order_id, title, response_type, required, options_json, requires_photo, photo_category, order_index, template_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', args: ['other-task', 'other-order', 'Other technician private task', 'TEXT', 1, '[]', 0, null, 1, 1] },
    { sql: 'INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json) VALUES (?, ?, ?, ?, ?, ?)', args: ['order-1', 'WORK_ORDER', 'order-1', 'CREATE', 1, JSON.stringify({ assigned_technician_id: technician.id })] },
    { sql: 'INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json) VALUES (?, ?, ?, ?, ?, ?)', args: ['other-order', 'WORK_ORDER', 'other-order', 'CREATE', 1, JSON.stringify({ assigned_technician_id: otherTechnician.id })] },
  ], 'write')
}

async function row(database: Client, sql: string, args: Array<string | number> = []): Promise<Record<string, unknown> | undefined> {
  return (await database.execute({ sql, args })).rows[0]
}

async function scalar(database: Client, sql: string, args: Array<string | number> = []): Promise<number> {
  return Number((await row(database, sql, args))?.count)
}

async function expectCardinality(database: Client, table: 'work_order_task_responses' | 'work_order_materials' | 'work_order_attachments' | 'work_order_signatures'): Promise<number> {
  return scalar(database, `SELECT COUNT(*) AS count FROM ${table} WHERE work_order_id = ?`, ['order-1'])
}
