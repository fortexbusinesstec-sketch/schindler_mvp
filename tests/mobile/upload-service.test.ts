import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createClient, type Client } from '@libsql/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))

import {
  cleanupExpiredUploads,
  confirmUpload,
  prepareUpload,
  type UploadStorage,
} from '@/lib/mobile/uploads/upload-service'

let client: Client | undefined
let directory: string | undefined
let identifierSequence = 0

const context = { userId: 'technician-1', deviceId: 'device-1' }
const now = new Date('2026-07-20T10:00:00.000Z')

beforeEach(() => {
  identifierSequence = 0
})

afterEach(async () => {
  client?.close()
  client = undefined
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

describe('secure mobile uploads', () => {
  it('prepares only a permitted bounded photo for its assigned technician with a server-owned key', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()

    const prepared = await prepareUpload({
      ...context,
      workOrderId: '../order/1',
      taskId: 'unsafe-task',
      category: 'AFTER',
      kind: 'PHOTO',
      contentType: 'image/jpeg',
      fileSize: 1024,
    }, runtime(storage))

    expect(prepared).toMatchObject({
      method: 'PUT',
      required_headers: { 'Content-Type': 'image/jpeg' },
      expires_at: '2026-07-20T10:10:00.000Z',
    })
    expect(storage.presignPut).toHaveBeenCalledWith(expect.objectContaining({
      key: expect.stringMatching(/^ot/),
      contentType: 'image/jpeg',
      expiresInSeconds: 600,
    }))
    const upload = await row(client, 'SELECT r2_key, completed_at, confirmed_at FROM mobile_uploads WHERE id = ?', [prepared.upload_id])
    expect(upload).toEqual(expect.objectContaining({
      r2_key: expect.stringMatching(/^ot\/..%2Forder%2F1\/[0-9a-f-]{36}\.jpg$/),
      completed_at: null,
      confirmed_at: null,
    }))
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
  })

  it.each([
    { contentType: 'image/gif', fileSize: 1, reason: 'Unsupported upload content type' },
    { contentType: 'image/png', fileSize: 15 * 1024 * 1024 + 1, reason: 'Upload exceeds the 15 MiB limit' },
  ])('rejects invalid declarations before presigning: $reason', async ({ contentType, fileSize, reason }) => {
    client = await createUploadDatabase()
    const storage = fakeStorage()

    await expect(prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType, fileSize,
    }, runtime(storage))).rejects.toMatchObject({ name: 'UploadServiceError', message: reason })
    expect(storage.presignPut).not.toHaveBeenCalled()
  })

  it('does not prepare an upload for an unassigned technician', async () => {
    client = await createUploadDatabase()

    await expect(prepareUpload({
      ...context, workOrderId: 'other-order', taskId: null, category: null, kind: 'PHOTO', contentType: 'image/png', fileSize: 100,
    }, runtime(fakeStorage()))).rejects.toMatchObject({ name: 'UploadServiceError', message: 'Work order is not assigned to this technician' })
  })

  it('does not return a presigned capability when assignment changes while it is being signed', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    storage.presignPut = vi.fn(async (input) => {
      await client!.execute({ sql: "UPDATE work_orders SET status = 'pending' WHERE id = ?", args: ['order-1'] })
      return `https://r2.example.test/${input.key}`
    })

    await expect(prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 100,
    }, runtime(storage))).rejects.toMatchObject({ message: 'Work order is not assigned to this technician' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_uploads')).toBe(0)
  })

  it('confirms the exact prepared object once and publishes only server-derived attachment metadata', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage({ checksum: 'checksum-from-r2' })
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
      checksum: 'checksum-from-r2',
    }, runtime(storage))

    const first = await confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage))
    const second = await confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage))

    expect(first).toEqual(second)
    expect(first).toEqual(expect.objectContaining({ kind: 'PHOTO', attachment_id: expect.any(String) }))
    expect(storage.headObject).toHaveBeenCalledTimes(1)
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(1)
    expect(await row(client, 'SELECT file_url, r2_key, content_type, file_size, checksum, confirmed_at FROM work_order_attachments'))
      .toEqual(expect.objectContaining({
        file_url: expect.stringMatching(/^https:\/\/cdn\.example\.test\/ot\//),
        content_type: 'image/png', file_size: 144, checksum: 'checksum-from-r2', confirmed_at: now.toISOString(),
      }))
    expect(await row(client, 'SELECT completed_at, confirmed_at FROM mobile_uploads WHERE id = ?', [prepared.upload_id]))
      .toEqual({ completed_at: now.toISOString(), confirmed_at: now.toISOString() })
  })

  it('rejects a missing or mismatched object without publishing attachment metadata', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage({ contentType: 'image/jpeg' })
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
    }, runtime(storage))

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ name: 'UploadServiceError', message: 'Uploaded object does not match its prepared declaration' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
  })

  it('requires a declared checksum to be returned unchanged by HeadObject', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage({ checksum: null })
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144, checksum: 'declared',
    }, runtime(storage))

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ message: 'Uploaded object does not match its prepared declaration' })
  })

  it('does not publish an object if ownership changes while confirmation is in flight', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
    }, runtime(storage))
    storage.headObject = vi.fn(async ({ key, bucket }) => {
      await client!.execute({ sql: 'UPDATE work_orders SET assigned_technician_id = ? WHERE id = ?', args: ['technician-2', 'order-1'] })
      return { key, bucket, contentType: 'image/png', contentLength: 144, checksum: null }
    })

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ message: 'Work order is not assigned to this technician' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
  })

  it('does not publish when the upload expires after HeadObject but before the final transaction', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    let currentTime = new Date(now)
    const clockedRuntime = { ...runtime(storage), now: () => currentTime }
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
    }, clockedRuntime)
    storage.headObject = vi.fn(async ({ key, bucket }) => {
      currentTime = new Date('2026-07-20T10:10:00.000Z')
      return { key, bucket, contentType: 'image/png', contentLength: 144, checksum: null }
    })

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, clockedRuntime))
      .rejects.toMatchObject({ message: 'Prepared upload has expired' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
  })

  it('does not publish metadata when HeadObject cannot find the prepared object', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    storage.headObject = vi.fn(async () => {
      const missing = new Error('Object missing')
      missing.name = 'NotFound'
      throw missing
    })
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
    }, runtime(storage))

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ name: 'UploadServiceError', message: 'Uploaded object was not found' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_attachments')).toBe(0)
  })

  it('rejects confirmation when stored destination provenance is inconsistent with the prepared kind', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 144,
    }, runtime(storage))
    await client.execute({
      sql: 'UPDATE mobile_uploads SET destination_entity_type = ? WHERE id = ?', args: ['WORK_ORDER_SIGNATURE', prepared.upload_id],
    })

    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: prepared.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ name: 'UploadServiceError', message: 'Prepared upload provenance is invalid' })
    expect(storage.headObject).not.toHaveBeenCalled()
  })

  it('publishes at most one signature per work order, while signer metadata is attached later by the mutation', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const first = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: null, category: null, kind: 'SIGNATURE', contentType: 'image/png', fileSize: 200,
    }, runtime(storage))
    const second = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: null, category: null, kind: 'SIGNATURE', contentType: 'image/png', fileSize: 200,
    }, runtime(storage))

    await confirmUpload({ ...context, workOrderId: 'order-1', uploadId: first.upload_id }, runtime(storage))
    await expect(confirmUpload({ ...context, workOrderId: 'order-1', uploadId: second.upload_id }, runtime(storage)))
      .rejects.toMatchObject({ name: 'UploadServiceError', message: 'A signature is already confirmed for this work order' })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM work_order_signatures')).toBe(1)
  })

  it('deletes expired unconfirmed objects and records without touching confirmed uploads', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 100,
    }, runtime(storage))
    await client.execute({ sql: 'UPDATE mobile_uploads SET expires_at = ? WHERE id = ?', args: ['2020-01-01T00:00:00.000Z', prepared.upload_id] })

    await expect(cleanupExpiredUploads({ client, storage, now: () => now, limit: 10 })).resolves.toEqual({ deleted: 1 })
    expect(storage.deleteObject).toHaveBeenCalledWith(expect.objectContaining({ key: expect.stringContaining('ot/') }))
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_uploads')).toBe(0)
  })

  it('keeps an expired row after a transient R2 delete failure and removes it on a later retry', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 100,
    }, runtime(storage))
    await client.execute({ sql: 'UPDATE mobile_uploads SET expires_at = ? WHERE id = ?', args: ['2020-01-01T00:00:00.000Z', prepared.upload_id] })
    storage.deleteObject = vi.fn()
      .mockRejectedValueOnce(new Error('temporary R2 failure'))
      .mockResolvedValueOnce(undefined)

    await expect(cleanupExpiredUploads({ client, storage, now: () => now })).resolves.toEqual({ deleted: 0 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_uploads')).toBe(1)
    await expect(cleanupExpiredUploads({ client, storage, now: () => now })).resolves.toEqual({ deleted: 1 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_uploads')).toBe(0)
  })

  it('treats an already-missing expired R2 object as safely cleaned up', async () => {
    client = await createUploadDatabase()
    const storage = fakeStorage()
    const prepared = await prepareUpload({
      ...context, workOrderId: 'order-1', taskId: 'task-1', category: 'AFTER', kind: 'PHOTO', contentType: 'image/png', fileSize: 100,
    }, runtime(storage))
    await client.execute({ sql: 'UPDATE mobile_uploads SET expires_at = ? WHERE id = ?', args: ['2020-01-01T00:00:00.000Z', prepared.upload_id] })
    storage.deleteObject = vi.fn(async () => {
      const missing = new Error('already missing')
      missing.name = 'NotFound'
      throw missing
    })

    await expect(cleanupExpiredUploads({ client, storage, now: () => now })).resolves.toEqual({ deleted: 1 })
    expect(await scalar(client, 'SELECT COUNT(*) AS count FROM mobile_uploads')).toBe(0)
  })
})

function runtime(storage: UploadStorage) {
  return {
    client: client!, storage, now: () => now,
    createId: () => `00000000-0000-4000-8000-${String(++identifierSequence).padStart(12, '0')}`,
  }
}

function fakeStorage(overrides: Partial<{ contentType: string; contentLength: number; checksum: string | null }> = {}): UploadStorage {
  let prepared: { key: string; contentType: string; contentLength: number } | undefined
  return {
    presignPut: vi.fn(async (input) => {
      prepared = input
      return 'https://r2.example.test/signed-put'
    }),
    headObject: vi.fn(async ({ key, bucket }) => ({
      key, bucket,
      contentType: overrides.contentType ?? prepared?.contentType ?? null,
      contentLength: overrides.contentLength ?? prepared?.contentLength ?? null,
      checksum: overrides.checksum ?? null,
    })),
    deleteObject: vi.fn(async () => undefined),
    publicUrl: (key) => `https://cdn.example.test/${key}`,
    bucket: 'private-evidence',
  }
}

async function createUploadDatabase(): Promise<Client> {
  directory = await mkdtemp(join(tmpdir(), 'schindler-upload-'))
  const database = createClient({ url: `file:${join(directory, 'upload.db')}` })
  await database.batch([
    `CREATE TABLE work_orders (id TEXT PRIMARY KEY, assigned_technician_id TEXT NOT NULL, status TEXT NOT NULL)`,
    `CREATE TABLE work_order_tasks (id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL)`,
    `CREATE TABLE work_order_attachments (
      id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL, work_order_task_id TEXT, file_url TEXT NOT NULL, category TEXT,
      r2_key TEXT NOT NULL, content_type TEXT NOT NULL, file_size INTEGER NOT NULL, checksum TEXT, confirmed_at TEXT NOT NULL
    )`,
    `CREATE TABLE work_order_signatures (
      id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL UNIQUE, signer_name TEXT NOT NULL, signer_title TEXT,
      r2_key TEXT NOT NULL, signed_at TEXT NOT NULL, confirmed_at TEXT NOT NULL
    )`,
    `CREATE TABLE mobile_uploads (
      id TEXT PRIMARY KEY, user_id TEXT, device_id TEXT, work_order_id TEXT, work_order_task_id TEXT,
      upload_token_hash TEXT NOT NULL UNIQUE, r2_key TEXT NOT NULL, content_type TEXT NOT NULL, file_size INTEGER NOT NULL,
      checksum TEXT, upload_kind TEXT NOT NULL, category TEXT, destination_entity_type TEXT NOT NULL,
      destination_entity_id TEXT, expires_at TEXT NOT NULL, completed_at TEXT, confirmed_at TEXT
    )`,
  ], 'write')
  await database.batch([
    { sql: 'INSERT INTO work_orders (id, assigned_technician_id, status) VALUES (?, ?, ?)', args: ['order-1', 'technician-1', 'assigned'] },
    { sql: 'INSERT INTO work_orders (id, assigned_technician_id, status) VALUES (?, ?, ?)', args: ['../order/1', 'technician-1', 'assigned'] },
    { sql: 'INSERT INTO work_orders (id, assigned_technician_id, status) VALUES (?, ?, ?)', args: ['other-order', 'technician-2', 'assigned'] },
    { sql: 'INSERT INTO work_order_tasks (id, work_order_id) VALUES (?, ?)', args: ['task-1', 'order-1'] },
    { sql: 'INSERT INTO work_order_tasks (id, work_order_id) VALUES (?, ?)', args: ['unsafe-task', '../order/1'] },
  ], 'write')
  return database
}

async function row(database: Client, sql: string, args: string[] = []): Promise<Record<string, unknown> | undefined> {
  return (await database.execute({ sql, args })).rows[0]
}

async function scalar(database: Client, sql: string): Promise<number> {
  return Number((await row(database, sql))?.count)
}
