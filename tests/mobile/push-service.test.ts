import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import type { MobileMutation, MutationType } from '@/lib/mobile/contracts'
import { parseMutationPayload } from '@/lib/mobile/sync/mutation-handlers'
import { MobileSyncBusyError, pushMutations } from '@/lib/mobile/sync/push-service'

let client: Client | undefined
let concurrentClient: Client | undefined
let directory: string | undefined

afterEach(async () => {
  client?.close()
  concurrentClient?.close()
  client = undefined
  concurrentClient = undefined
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

  it('parses START_ORDER with location_justification when GPS is unavailable', () => {
    expect(parseMutationPayload({
      mutation_id: '00000000-0000-4000-8000-000000000099',
      work_order_id: 'order-1',
      base_revision: 1,
      type: 'START_ORDER',
      occurred_at: '2026-07-20T12:00:00.000Z',
      payload: { location_justification: 'GPS denegado por el cliente' },
    }).value).toEqual({ location_justification: 'GPS denegado por el cliente' })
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

  it('scopes idempotent replay to the authenticated technician', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertOrder(client, 'order-2', { technicianId: 'technician-2' })
    const sharedId = id('a')

    const first = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', { latitude: 1, longitude: 2 }, { mutation_id: sharedId })],
    }, { client })
    const second = await pushMutations({
      userId: 'technician-2', deviceId: 'device-2', mutations: [mutation('START_ORDER', { latitude: 3, longitude: 4 }, {
        mutation_id: sharedId, work_order_id: 'order-2',
      })],
    }, { client })

    expect(first[0]).toMatchObject({ status: 'applied', server_revision: 2 })
    expect(second[0]).toMatchObject({ status: 'applied', server_revision: 2 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM processed_mutations WHERE mutation_id = ?', [sharedId])).toBe(2)
  })

  it('derives response, material, and signature IDs from the caller and order as well as mutation id', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertOrder(client, 'order-2', { technicianId: 'technician-2' })
    await insertTask(client, { id: 'task-1', responseType: 'TEXT', workOrderId: 'order-1' })
    await insertTask(client, { id: 'task-2', responseType: 'TEXT', workOrderId: 'order-2' })
    await insertUpload(client, { id: 'upload-1', userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-1' })
    await insertUpload(client, { id: 'upload-2', userId: 'technician-2', deviceId: 'device-2', workOrderId: 'order-2' })
    const sharedId = id('i')

    const first = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('SAVE_RESPONSE', { task_id: 'task-1', response: 'one', task_template_version: 1 }, { mutation_id: sharedId }),
        mutation('ADD_MATERIAL', { description: 'One', quantity: 1 }, { mutation_id: id('j'), base_revision: 2 }),
        mutation('SAVE_SIGNATURE', { upload_id: 'upload-1', signer_name: 'One' }, { mutation_id: id('k'), base_revision: 3 }),
      ],
    }, { client })
    const second = await pushMutations({
      userId: 'technician-2', deviceId: 'device-2', mutations: [
        mutation('SAVE_RESPONSE', { task_id: 'task-2', response: 'two', task_template_version: 1 }, { mutation_id: sharedId, work_order_id: 'order-2' }),
        mutation('ADD_MATERIAL', { description: 'Two', quantity: 1 }, { mutation_id: id('j'), work_order_id: 'order-2', base_revision: 2 }),
        mutation('SAVE_SIGNATURE', { upload_id: 'upload-2', signer_name: 'Two' }, { mutation_id: id('k'), work_order_id: 'order-2', base_revision: 3 }),
      ],
    }, { client })

    expect(first.map((result) => result.status)).toEqual(['applied', 'applied', 'applied'])
    expect(second.map((result) => result.status)).toEqual(['applied', 'applied', 'applied'])
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_task_responses')).toBe(2)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_materials')).toBe(2)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_signatures')).toBe(2)
  })

  it('recovers an expired write lease using database time', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await client.execute({
      sql: 'INSERT INTO mobile_sync_locks (lock_key, lease_id, expires_at) VALUES (?, ?, ?)',
      args: ['mobile-push-write', 'crashed-writer', '1970-01-01T00:00:00.000Z'],
    })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', { latitude: 1, longitude: 2 })],
    }, {
      client,
      maxLeaseWaitMs: 100,
    })

    expect(result.status).toBe('applied')
  })

  it('bounds lease waiting when the wall clock moves backwards', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await client.execute({
      sql: `INSERT INTO mobile_sync_locks (lock_key, lease_id, expires_at)
            VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', julianday('now') + 1000.0 / 86400000.0))`,
      args: ['mobile-push-write', 'live-writer'],
    })
    let monotonicNow = 0
    let wallNow = new Date()
    let sleepCalls = 0

    await expect(pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', { latitude: 1, longitude: 2 })],
    }, {
      client,
      now: () => wallNow,
      monotonicNow: () => monotonicNow,
      sleep: async (milliseconds) => {
        monotonicNow += milliseconds
        wallNow = new Date(wallNow.getTime() - 1_000)
        sleepCalls += 1
        if (sleepCalls > 4) throw new Error('lease wait exceeded its bounded attempt budget')
      },
      maxLeaseWaitMs: 50,
    })).rejects.toBeInstanceOf(MobileSyncBusyError)
  })

  it('does not let a fast application clock steal an unexpired database lease', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await client.execute({
      sql: `INSERT INTO mobile_sync_locks (lock_key, lease_id, expires_at)
            VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', julianday('now') + 1000.0 / 86400000.0))`,
      args: ['mobile-push-write', 'live-writer'],
    })
    let monotonicNow = 0

    await expect(pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('START_ORDER', { latitude: 1, longitude: 2 })],
    }, {
      client,
      now: () => new Date('2099-01-01T00:00:00.000Z'),
      monotonicNow: () => monotonicNow,
      sleep: async (milliseconds) => { monotonicNow += milliseconds },
      maxLeaseWaitMs: 50,
    })).rejects.toBeInstanceOf(MobileSyncBusyError)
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
    expect(await row(client, 'SELECT description, quantity FROM work_order_materials WHERE description = ?', ['Brake shoe']))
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

  it('cannot rebind confirmed photo provenance to satisfy another required task', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1', { status: 'in_progress' })
    await insertTask(client, { id: 'generic-task', required: true, requiresPhoto: false })
    await insertTask(client, { id: 'required-photo-task', required: true, requiresPhoto: true, photoCategory: 'AFTER' })
    await client.execute({
      sql: `INSERT INTO work_order_attachments (id, work_order_id, work_order_task_id, category, confirmed_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: ['generic-photo', 'order-1', 'generic-task', 'BEFORE', '2026-07-20T10:00:00.000Z'],
    })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('REGISTER_ATTACHMENT', {
        attachment_id: 'generic-photo', task_id: 'required-photo-task', category: 'AFTER',
      })],
    }, { client })

    expect(result).toMatchObject({ status: 'rejected' })
    expect(await row(client, 'SELECT work_order_task_id, category FROM work_order_attachments WHERE id = ?', ['generic-photo']))
      .toMatchObject({ work_order_task_id: 'generic-task', category: 'BEFORE' })
  })

  it('derives signature storage and confirmation only from an authenticated confirmed signature upload', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertUpload(client, { id: 'signature-upload', userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-1' })

    const [applied] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_SIGNATURE', {
        upload_id: 'signature-upload', signer_name: 'Client', signer_title: 'Supervisor', r2_key: 'forged/key',
      })],
    }, { client })
    const [forged] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_SIGNATURE', {
        upload_id: 'missing-upload', signer_name: 'Client', r2_key: 'forged/key',
      }, { mutation_id: id('b'), base_revision: 2 })],
    }, { client })
    await insertUpload(client, { id: 'other-user-upload', userId: 'technician-2', deviceId: 'device-2', workOrderId: 'order-1' })
    const [crossUser] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_SIGNATURE', {
        upload_id: 'other-user-upload', signer_name: 'Client', r2_key: 'forged/key',
      }, { mutation_id: id('c'), base_revision: 2 })],
    }, { client })
    await insertOrder(client, 'order-2')
    await insertUpload(client, { id: 'other-order-upload', userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-2' })
    const [crossOrder] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_SIGNATURE', {
        upload_id: 'other-order-upload', signer_name: 'Client', r2_key: 'forged/key',
      }, { mutation_id: id('h'), base_revision: 2 })],
    }, { client })

    expect(applied).toMatchObject({ status: 'applied' })
    expect(await row(client, 'SELECT r2_key, confirmed_at FROM work_order_signatures WHERE work_order_id = ?', ['order-1']))
      .toMatchObject({ r2_key: 'uploads/signature-upload.png', confirmed_at: '2026-07-20T09:59:00.000Z' })
    expect([forged.status, crossUser.status, crossOrder.status]).toEqual(['rejected', 'rejected', 'rejected'])
  })

  it('binds signer metadata only to the signature published by the confirmed upload', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')
    await insertUpload(client, { id: 'signature-upload', userId: 'technician-1', deviceId: 'device-1', workOrderId: 'order-1' })
    await client.execute({
      sql: 'UPDATE work_order_signatures SET r2_key = ?, signed_at = ? WHERE work_order_id = ?',
      args: ['published/by-confirm.png', '2026-07-20T09:58:00.000Z', 'order-1'],
    })

    const [result] = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('SAVE_SIGNATURE', {
        upload_id: 'signature-upload', signer_name: 'Client', signer_title: 'Supervisor',
      })],
    }, { client })

    expect(result).toMatchObject({ status: 'rejected' })
    expect(await row(client, 'SELECT r2_key, signed_at, signer_name FROM work_order_signatures WHERE work_order_id = ?', ['order-1']))
      .toMatchObject({ r2_key: 'published/by-confirm.png', signed_at: '2026-07-20T09:58:00.000Z', signer_name: '' })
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

  it('merges a different stale target while in progress but conflicts on the same task target', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1', { revision: 3, status: 'in_progress' })
    await insertTask(client, { id: 'task-a', responseType: 'TEXT' })
    await insertTask(client, { id: 'task-b', responseType: 'TEXT' })
    await client.execute({
      sql: `INSERT INTO mobile_change_log (work_order_id, entity_type, entity_id, operation, revision, payload_json)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: ['order-1', 'WORK_ORDER', 'order-1', 'SAVE_RESPONSE', 3, '{"target":{"kind":"task","id":"task-a"}}'],
    })

    const results = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('SAVE_RESPONSE', { task_id: 'task-b', response: 'independent', task_template_version: 1 }, { base_revision: 1 }),
        mutation('SAVE_RESPONSE', { task_id: 'task-a', response: 'same target', task_template_version: 1 }, { mutation_id: id('d'), base_revision: 1 }),
      ],
    }, { client })

    expect(results.map((result) => result.status)).toEqual(['applied', 'conflict'])
  })

  it('rejects a material identifier collision without aborting later batch items', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')

    const results = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('ADD_MATERIAL', { material_id: 'attacker-id', description: 'First', quantity: 1 }),
        mutation('ADD_MATERIAL', { material_id: 'attacker-id', description: 'Collision', quantity: 1 }, { mutation_id: id('e'), base_revision: 2 }),
        mutation('START_ORDER', { latitude: 1, longitude: 2 }, { mutation_id: id('f'), base_revision: 2 }),
      ],
    }, { client })

    expect(results.map((result) => result.status)).toEqual(['applied', 'rejected', 'applied'])
    expect(results[1]?.message).toMatch(/Material id already exists/i)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_materials')).toBe(1)
  })

  it('updates and removes field material notes', async () => {
    client = await createPushDatabase()
    await insertOrder(client, 'order-1')

    const created = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('ADD_MATERIAL', { material_id: 'note-1', description: 'Cable 3m' }),
      ],
    }, { client })
    expect(created[0]?.status).toBe('applied')
    expect(await row(client, 'SELECT description, quantity FROM work_order_materials WHERE id = ?', ['note-1']))
      .toMatchObject({ description: 'Cable 3m', quantity: 1 })

    const updated = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('UPDATE_MATERIAL', { material_id: 'note-1', description: 'Cable 5m' }, { mutation_id: id('u1'), base_revision: 2 }),
      ],
    }, { client })
    expect(updated[0]?.status).toBe('applied')
    expect(await row(client, 'SELECT description, quantity FROM work_order_materials WHERE id = ?', ['note-1']))
      .toMatchObject({ description: 'Cable 5m', quantity: 1 })

    const removed = await pushMutations({
      userId: 'technician-1', deviceId: 'device-1', mutations: [
        mutation('REMOVE_MATERIAL', { material_id: 'note-1' }, { mutation_id: id('r1'), base_revision: 3 }),
      ],
    }, { client })
    expect(removed[0]?.status).toBe('applied')
    expect(await row(client, 'SELECT id FROM work_order_materials WHERE id = ?', ['note-1'])).toBeUndefined()
  })

  it('serializes distinct local clients through the database and preserves both revisions', async () => {
    client = await createPushDatabase()
    concurrentClient = createClient({ url: `file:${join(directory!, 'push.db')}` })
    await insertOrder(client, 'order-1')

    const results = await Promise.all([
      pushMutations({ userId: 'technician-1', deviceId: 'device-1', mutations: [mutation('ADD_MATERIAL', { description: 'One', quantity: 1 })] }, { client }),
      pushMutations({ userId: 'technician-1', deviceId: 'device-2', mutations: [mutation('ADD_MATERIAL', { description: 'Two', quantity: 1 }, { mutation_id: id('g') })] }, { client: concurrentClient }),
    ])

    expect(results.flat().map((result) => result.status)).toEqual(['applied', 'applied'])
    expect((await row(client, 'SELECT server_revision FROM work_orders WHERE id = ?', ['order-1']))?.server_revision).toBe(3)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_materials')).toBe(2)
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
      id TEXT PRIMARY KEY, mutation_id TEXT NOT NULL, user_id TEXT NOT NULL, processed_at TEXT, response_json TEXT,
      UNIQUE (user_id, mutation_id)
    )`,
    `CREATE TABLE work_order_conflicts (
      id TEXT PRIMARY KEY, work_order_id TEXT, mutation_id TEXT, client_revision INTEGER, server_revision INTEGER,
      conflict_json TEXT, resolved_at TEXT, created_at TEXT
    )`,
    `CREATE TABLE mobile_change_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, work_order_id TEXT, entity_type TEXT, entity_id TEXT, operation TEXT,
      revision INTEGER, payload_json TEXT
    )`,
    `CREATE TABLE mobile_sync_locks (
      lock_key TEXT PRIMARY KEY, lease_id TEXT NOT NULL, expires_at TEXT NOT NULL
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
    `CREATE TABLE mobile_uploads (
      id TEXT PRIMARY KEY, user_id TEXT, device_id TEXT, work_order_id TEXT, r2_key TEXT, upload_kind TEXT,
      destination_entity_type TEXT, destination_entity_id TEXT, completed_at TEXT, confirmed_at TEXT
    )`,
  ], 'write')
  return database
}

async function insertUpload(database: Client, input: { id: string; userId: string; deviceId: string; workOrderId: string }): Promise<void> {
  await database.execute({
    sql: `INSERT INTO mobile_uploads (
            id, user_id, device_id, work_order_id, r2_key, upload_kind, destination_entity_type, destination_entity_id, completed_at, confirmed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      input.id, input.userId, input.deviceId, input.workOrderId, `uploads/${input.id}.png`, 'SIGNATURE',
      'WORK_ORDER_SIGNATURE', input.workOrderId, '2026-07-20T09:59:00.000Z', '2026-07-20T09:59:00.000Z',
    ],
  })
  await database.execute({
    sql: `INSERT INTO work_order_signatures (id, work_order_id, signer_name, signer_title, r2_key, signed_at, confirmed_at)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM work_order_signatures WHERE work_order_id = ?)`,
    args: [
      `signature-${input.id}`, input.workOrderId, '', null, `uploads/${input.id}.png`,
      '2026-07-20T09:59:00.000Z', '2026-07-20T09:59:00.000Z', input.workOrderId,
    ],
  })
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
  workOrderId: string
  responseType: string
  required: boolean
  requiresPhoto: boolean
  photoCategory: string | null
  templateVersion: number
}>): Promise<void> {
  await database.execute({
    sql: `INSERT INTO work_order_tasks (id, work_order_id, response_type, required, options_json, requires_photo, photo_category, template_version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [input.id!, input.workOrderId ?? 'order-1', input.responseType ?? 'TEXT', input.required ? 1 : 0, '[]', input.requiresPhoto ? 1 : 0,
      input.photoCategory ?? null, input.templateVersion ?? 1],
  })
}

async function row(database: Client, sql: string, args: Array<string | number | null>): Promise<Record<string, unknown> | undefined> {
  return (await database.execute({ sql, args })).rows[0]
}

async function scalar(database: Client, sql: string, args: Array<string | number | null> = []): Promise<number> {
  return Number((await row(database, sql, args))?.count)
}
