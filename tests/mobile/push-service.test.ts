import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import type { MobileMutation, MutationType } from '@/lib/mobile/contracts'
import { pushMutations } from '@/lib/mobile/sync/push-service'

let client: Client | undefined
let directory: string | undefined

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('mobile push synchronization', () => {
  it('starts an assigned order with the occurred time and GPS, revision, and change log in one result', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', {
        latitude: -12.0464,
        longitude: -77.0428,
        accuracy_meters: 8,
      })],
    }, { client })

    expect(result).toMatchObject({ status: 'applied', server_revision: 2 })
    expect(await row(client, 'SELECT status, started_at, geolocation, server_revision FROM work_orders WHERE id = ?', ['order-1']))
      .toMatchObject({ status: 'in_progress', started_at: '2026-07-20T10:00:00.000Z', server_revision: 2 })
    expect(JSON.parse((await row(client, 'SELECT geolocation FROM work_orders WHERE id = ?', ['order-1']))?.geolocation as string))
      .toEqual({ latitude: -12.0464, longitude: -77.0428, accuracy_meters: 8 })
    expect(await row(client, 'SELECT operation, revision FROM mobile_change_log WHERE work_order_id = ?', ['order-1']))
      .toMatchObject({ operation: 'START_ORDER', revision: 2 })
  })

  it('returns duplicate for the same mutation id without a second write, including concurrent retries', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    const item = mutation('START_ORDER', { latitude: 1, longitude: 2 })

    const first = await pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [item] }, { client })
    const concurrent = await Promise.all([
      pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [item] }, { client }),
      pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [item] }, { client }),
    ])

    expect(first[0]).toMatchObject({ status: 'applied', server_revision: 2 })
    expect(concurrent.flat()).toEqual([
      expect.objectContaining({ status: 'duplicate', server_revision: 2 }),
      expect.objectContaining({ status: 'duplicate', server_revision: 2 }),
    ])
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_change_log WHERE work_order_id = ?', ['order-1'])).toBe(1)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM processed_mutations')).toBe(1)
  })

  it('rejects an order that has never belonged to the requesting technician', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'other-order', { technicianId: 'technician-2' })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', { latitude: 1, longitude: 2 }, { work_order_id: 'other-order' })],
    }, { client })

    expect(result).toMatchObject({ status: 'rejected', server_revision: 1, message: 'Work order is not assigned to this technician' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_change_log')).toBe(0)
  })

  it('stores typed task responses and materials with only positive quantities', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertTask(client, { id: 'boolean-task', responseType: 'BOOLEAN' })

    const response = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('SAVE_RESPONSE', { task_id: 'boolean-task', response: true, notes: 'working', task_template_version: 1 }),
        mutation('ADD_MATERIAL', { material_id: 'material-1', description: 'Brake shoe', quantity: 2, unit: 'ea' }, { mutation_id: id('2') }),
        mutation('ADD_MATERIAL', { material_id: 'material-bad', description: 'Bad', quantity: 0 }, { mutation_id: id('3') }),
      ],
    }, { client })

    expect(response.map((item) => item.status)).toEqual(['applied', 'applied', 'rejected'])
    expect(await row(client, 'SELECT response_json, device_id, completed_at FROM work_order_task_responses WHERE work_order_task_id = ?', ['boolean-task']))
      .toMatchObject({ response_json: 'true', device_id: 'device-1', completed_at: '2026-07-20T10:00:00.000Z' })
    expect(await row(client, 'SELECT description, quantity FROM work_order_materials WHERE id = ?', ['material-1']))
      .toMatchObject({ description: 'Brake shoe', quantity: 2 })
    expect(await row(client, 'SELECT id FROM work_order_materials WHERE id = ?', ['material-bad'])).toBeUndefined()
  })

  it('derives completion requirements from the server task, attachment, and signature snapshots', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1', { status: 'in_progress' })
    await insertTask(client, { id: 'required-photo-task', required: true, requiresPhoto: true, photoCategory: 'AFTER' })
    const complete = mutation('COMPLETE_ORDER', {})

    await expect(pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [complete] }, { client }))
      .resolves.toEqual([expect.objectContaining({ status: 'rejected', message: 'Required task responses are incomplete' })])
    await client.execute({ sql: `INSERT INTO work_order_task_responses (id, work_order_id, work_order_task_id, response_json, completed_at)
                                VALUES (?, ?, ?, ?, ?)`, args: ['response-1', 'order-1', 'required-photo-task', '"done"', '2026-07-20T10:00:00.000Z'] })
    await expect(pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('COMPLETE_ORDER', {}, { mutation_id: id('4') })] }, { client }))
      .resolves.toEqual([expect.objectContaining({ status: 'rejected', message: 'Required task photos are incomplete' })])
    await client.execute({ sql: `INSERT INTO work_order_attachments (id, work_order_id, work_order_task_id, category, confirmed_at)
                                VALUES (?, ?, ?, ?, ?)`, args: ['photo-1', 'order-1', 'required-photo-task', 'AFTER', '2026-07-20T10:00:00.000Z'] })
    await expect(pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('COMPLETE_ORDER', {}, { mutation_id: id('5') })] }, { client }))
      .resolves.toEqual([expect.objectContaining({ status: 'rejected', message: 'A confirmed signature is required' })])
    await client.execute({ sql: `INSERT INTO work_order_signatures (id, work_order_id, signer_name, r2_key, signed_at, confirmed_at)
                                VALUES (?, ?, ?, ?, ?, ?)`, args: ['signature-1', 'order-1', 'Client', 'signatures/1.png', '2026-07-20T10:00:00.000Z', '2026-07-20T10:00:00.000Z'] })

    const [result] = await pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('COMPLETE_ORDER', {}, { mutation_id: id('6') })] }, { client })
    expect(result).toMatchObject({ status: 'applied' })
    expect(await row(client, 'SELECT status, completed_at FROM work_orders WHERE id = ?', ['order-1']))
      .toMatchObject({ status: 'completed', completed_at: '2026-07-20T10:00:00.000Z' })
  })

  it('merges an independent response from a stale revision while the order remains assigned', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1', { revision: 3, status: 'assigned' })
    await insertTask(client, { id: 'text-task', responseType: 'TEXT' })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_RESPONSE', { task_id: 'text-task', response: 'checked', task_template_version: 1 }, { base_revision: 1 })],
    }, { client })

    expect(result).toMatchObject({ status: 'applied', server_revision: 4 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_task_responses WHERE work_order_task_id = ?', ['text-task'])).toBe(1)
  })

  it('preserves a response against changed task rules as a pending conflict', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1', { revision: 3, status: 'assigned' })
    await insertTask(client, { id: 'text-task', responseType: 'TEXT', templateVersion: 2 })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_RESPONSE', {
        task_id: 'text-task', response: 'checked', task_template_version: 1,
      }, { base_revision: 1 })],
    }, { client })

    expect(result).toMatchObject({ status: 'conflict', server_revision: 4, message: 'Task rules have changed' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_task_responses')).toBe(0)
    expect(await row(client, 'SELECT review_status FROM work_orders WHERE id = ?', ['order-1']))
      .toMatchObject({ review_status: 'pending' })
  })

  it('preserves stale execution as a pending conflict for cancelled and reassigned orders', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'cancelled-order', { status: 'cancelled', revision: 4 })
    await insertOrder(client, 'reassigned-order', { technicianId: 'technician-2', revision: 4 })
    await client.execute({ sql: `INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json)
                                VALUES (?, ?, ?, ?, ?, ?)`, args: ['reassigned-order', 'WORK_ORDER', 'reassigned-order', 'REASSIGN', 4, '{"previous_assigned_technician_id":"technician-1"}'] })

    const results = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('START_ORDER', { latitude: 1, longitude: 2 }, { work_order_id: 'cancelled-order' }),
        mutation('START_ORDER', { latitude: 1, longitude: 2 }, { mutation_id: id('7'), work_order_id: 'reassigned-order' }),
      ],
    }, { client })

    expect(results.map((item) => item.status)).toEqual(['conflict', 'conflict'])
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_conflicts')).toBe(2)
    expect(await row(client, 'SELECT status, review_status FROM work_orders WHERE id = ?', ['cancelled-order']))
      .toMatchObject({ status: 'cancelled', review_status: 'pending' })
    expect(JSON.parse((await row(client, 'SELECT conflict_json FROM work_order_conflicts WHERE work_order_id = ?', ['reassigned-order']))?.conflict_json as string))
      .toMatchObject({ mutation_id: id('7'), payload: { latitude: 1, longitude: 2 } })
  })

  it('keeps batch result order while independently applying, rejecting, and conflicting items', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertOrder(client, 'cancelled-order', { status: 'cancelled' })

    const results = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('START_ORDER', { latitude: 1, longitude: 2 }),
        mutation('ADD_MATERIAL', { material_id: 'bad', description: 'Bad', quantity: -1 }, { mutation_id: id('8') }),
        mutation('START_ORDER', { latitude: 1, longitude: 2 }, { mutation_id: id('9'), work_order_id: 'cancelled-order' }),
      ],
    }, { client })

    expect(results.map(({ mutation_id, status }) => ({ mutation_id, status }))).toEqual([
      { mutation_id: id('1'), status: 'applied' },
      { mutation_id: id('8'), status: 'rejected' },
      { mutation_id: id('9'), status: 'conflict' },
    ])
  })
})

function id(last: string): string {
  return `00000000-0000-4000-8000-00000000000${last}`
}

function mutation(type: MutationType, payload: Record<string, unknown>, overrides: Partial<{
  mutation_id: string
  work_order_id: string
  base_revision: number
}> = {}): MobileMutation {
  return {
    mutation_id: id('1'),
    work_order_id: 'order-1',
    base_revision: 1,
    type,
    occurred_at: '2026-07-20T10:00:00.000Z',
    payload,
    ...overrides,
  }
}

async function createPushDatabase(): Promise<Client> {
  directory = await mkdtemp(join(tmpdir(), 'schindler-push-'))
  const database = createClient({ url: `file:${join(directory, 'push.db')}` })
  await database.batch([
    `CREATE TABLE work_orders (
      id TEXT PRIMARY KEY, assigned_technician_id TEXT NOT NULL, status TEXT NOT NULL, server_revision INTEGER NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'none', started_at TEXT, completed_at TEXT, geolocation TEXT, updated_at TEXT
    )`,
    `CREATE TABLE processed_mutations (
      id TEXT PRIMARY KEY, mutation_id TEXT NOT NULL UNIQUE, user_id TEXT, processed_at TEXT, response_json TEXT
    )`,
    `CREATE TABLE work_order_conflicts (
      id TEXT PRIMARY KEY, work_order_id TEXT, mutation_id TEXT, client_revision INTEGER, server_revision INTEGER,
      conflict_json TEXT, resolved_at TEXT, created_at TEXT
    )`,
    `CREATE TABLE mobile_change_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, work_order_id TEXT, entity_type TEXT, entity_id TEXT, operation TEXT,
      revision INTEGER, payload_json TEXT
    )`,
    `CREATE TABLE work_order_tasks (
      id TEXT PRIMARY KEY, work_order_id TEXT, response_type TEXT, required INTEGER, options_json TEXT,
      requires_photo INTEGER, photo_category TEXT, template_version INTEGER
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
      id TEXT PRIMARY KEY, work_order_id TEXT, work_order_task_id TEXT, category TEXT, confirmed_at TEXT
    )`,
    `CREATE TABLE work_order_signatures (
      id TEXT PRIMARY KEY, work_order_id TEXT UNIQUE, signer_name TEXT, signer_title TEXT, r2_key TEXT,
      signed_at TEXT, confirmed_at TEXT
    )`,
  ], 'write')
  return database
}

async function insertOrder(database: Client, id: string, overrides: Partial<{
  technicianId: string
  status: string
  revision: number
}> = {}): Promise<void> {
  await database.execute({
    sql: `INSERT INTO work_orders (id, assigned_technician_id, status, server_revision, review_status)
          VALUES (?, ?, ?, ?, ?)`,
    args: [id, overrides.technicianId ?? 'technician-1', overrides.status ?? 'assigned', overrides.revision ?? 1, 'none'],
  })
}

async function insertTask(database: Client, input: Partial<{
  id: string
  responseType: string
  required: boolean
  requiresPhoto: boolean
  photoCategory: string | null
  templateVersion: number
}>): Promise<void> {
  await database.execute({
    sql: `INSERT INTO work_order_tasks (id, work_order_id, response_type, required, options_json, requires_photo, photo_category, template_version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [input.id!, 'order-1', input.responseType ?? 'TEXT', input.required ? 1 : 0, '[]', input.requiresPhoto ? 1 : 0,
      input.photoCategory ?? null, input.templateVersion ?? 1],
  })
}

async function row(database: Client, sql: string, args: Array<string | number | null>): Promise<Record<string, unknown> | undefined> {
  return (await database.execute({ sql, args })).rows[0]
}

async function scalar(database: Client, sql: string, args: Array<string | number | null> = []): Promise<number> {
  return Number((await row(database, sql, args))?.count)
}
