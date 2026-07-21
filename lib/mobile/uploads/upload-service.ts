import { createHash, randomUUID } from 'node:crypto'

import type { Client } from '@libsql/client'

import { r2UploadStorage, type R2UploadStorage } from '@/lib/r2'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const UPLOAD_EXPIRY_SECONDS = 10 * 60
const ALLOWED_CONTENT_TYPES = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/heic', 'heic'],
  ['image/png', 'png'],
])
const PHOTO_CATEGORIES = new Set(['BEFORE', 'DURING', 'AFTER', 'EMERGENCY_EVIDENCE'])

export type UploadKind = 'PHOTO' | 'SIGNATURE'

export type PreparedUpload = {
  upload_id: string
  method: 'PUT'
  upload_url: string
  required_headers: { 'Content-Type': string; 'x-amz-checksum-sha256'?: string }
  expires_at: string
}

export type UploadConfirmation = {
  upload_id: string
  kind: UploadKind
  attachment_id?: string
  signature_id?: string
}

export type UploadStorage = R2UploadStorage

export type PrepareUploadInput = {
  userId: string
  deviceId: string | null
  workOrderId: string
  taskId: string | null
  category: string | null
  kind: UploadKind
  contentType: string
  fileSize: number
  checksum?: string | null
}

export type ConfirmUploadInput = Pick<PrepareUploadInput, 'userId' | 'deviceId' | 'workOrderId'> & { uploadId: string }

type Queryable = Pick<Client, 'execute'>
type Database = Queryable & Pick<Client, 'transaction'>
type Runtime = {
  client?: Database
  storage?: UploadStorage
  now?: () => Date
  createId?: () => string
}

type PreparedRow = {
  id: string
  user_id: string | null
  device_id: string | null
  work_order_id: string | null
  work_order_task_id: string | null
  r2_key: string
  content_type: string
  file_size: unknown
  checksum: string | null
  upload_kind: string
  category: string | null
  destination_entity_type: string
  destination_entity_id: string | null
  expires_at: string
  completed_at: string | null
  confirmed_at: string | null
}

export class UploadServiceError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 = 400) {
    super(message)
    this.name = 'UploadServiceError'
  }
}

export async function prepareUpload(input: PrepareUploadInput, runtime: Runtime = {}): Promise<PreparedUpload> {
  validateDeclaration(input)
  const client = runtime.client ?? (await database())
  const storage = runtime.storage ?? r2UploadStorage
  const now = (runtime.now ?? (() => new Date()))()
  const createId = runtime.createId ?? randomUUID

  await requireActiveOwnedOrder(client, input.workOrderId, input.userId)
  if (input.taskId) await requireOrderTask(client, input.taskId, input.workOrderId)

  const extension = ALLOWED_CONTENT_TYPES.get(input.contentType)!
  const uploadId = createId()
  const destinationId = input.kind === 'PHOTO' ? createId() : input.workOrderId
  const key = `ot/${pathSafeSegment(input.workOrderId)}/${createId()}.${extension}`
  const expiresAt = new Date(now.getTime() + UPLOAD_EXPIRY_SECONDS * 1000).toISOString()
  const checksum = input.checksum ?? null
  const uploadUrl = await storage.presignPut({
    key,
    contentType: input.contentType,
    contentLength: input.fileSize,
    checksum,
    expiresInSeconds: UPLOAD_EXPIRY_SECONDS,
  })

  const transaction = await client.transaction('write')
  try {
    await requireActiveOwnedOrder(transaction, input.workOrderId, input.userId)
    if (input.taskId) await requireOrderTask(transaction, input.taskId, input.workOrderId)
    await transaction.execute({
    sql: `INSERT INTO mobile_uploads (
            id, user_id, device_id, work_order_id, work_order_task_id, upload_token_hash,
            r2_key, content_type, file_size, checksum, upload_kind, category,
            destination_entity_type, destination_entity_id, expires_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      uploadId, input.userId, input.deviceId, input.workOrderId, input.taskId, hash(uploadId), key,
      input.contentType, input.fileSize, checksum, input.kind, input.category,
      input.kind === 'PHOTO' ? 'WORK_ORDER_ATTACHMENT' : 'WORK_ORDER_SIGNATURE', destinationId, expiresAt,
    ],
    })
    await transaction.commit()
  } catch (error) {
    if (!transaction.closed) await transaction.rollback()
    throw error
  } finally {
    if (!transaction.closed) transaction.close()
  }

  return {
    upload_id: uploadId,
    method: 'PUT',
    upload_url: uploadUrl,
    required_headers: { 'Content-Type': input.contentType, ...(checksum ? { 'x-amz-checksum-sha256': checksum } : {}) },
    expires_at: expiresAt,
  }
}

export async function confirmUpload(input: ConfirmUploadInput, runtime: Runtime = {}): Promise<UploadConfirmation> {
  const client = runtime.client ?? (await database())
  const storage = runtime.storage ?? r2UploadStorage
  const now = (runtime.now ?? (() => new Date()))()
  const createId = runtime.createId ?? randomUUID

  await requireActiveOwnedOrder(client, input.workOrderId, input.userId)
  let upload = await preparedUpload(client, input)
  validatePreparedProvenance(upload, input.workOrderId)
  if (upload.work_order_task_id) await requireOrderTask(client, upload.work_order_task_id, input.workOrderId)
  if (upload.completed_at || upload.confirmed_at) return alreadyConfirmed(client, upload)
  if (new Date(upload.expires_at).getTime() < now.getTime()) throw new UploadServiceError('Prepared upload has expired', 409)

  let object: Awaited<ReturnType<UploadStorage['headObject']>>
  try {
    object = await storage.headObject({ key: upload.r2_key, bucket: storage.bucket })
  } catch (error) {
    if (isMissingObject(error)) throw new UploadServiceError('Uploaded object was not found', 404)
    throw error
  }
  if (
    object.key !== upload.r2_key || object.bucket !== storage.bucket ||
    object.contentType !== upload.content_type || object.contentLength !== integer(upload.file_size) ||
    (upload.checksum !== null && object.checksum !== upload.checksum)
  ) {
    throw new UploadServiceError('Uploaded object does not match its prepared declaration', 409)
  }

  const transaction = await client.transaction('write')
  try {
    await requireActiveOwnedOrder(transaction, input.workOrderId, input.userId)
    const current = await preparedUpload(transaction, input)
    validatePreparedProvenance(current, input.workOrderId)
    if (current.work_order_task_id) await requireOrderTask(transaction, current.work_order_task_id, input.workOrderId)
    if (current.completed_at || current.confirmed_at) {
      const result = await alreadyConfirmed(transaction, current)
      await transaction.rollback()
      return result
    }
    upload = current
    const commitNow = (runtime.now ?? (() => new Date()))()
    if (new Date(upload.expires_at).getTime() <= commitNow.getTime()) throw new UploadServiceError('Prepared upload has expired', 409)
    const confirmedAt = commitNow.toISOString()
    const provenanceChecksum = object.checksum ?? upload.checksum
    let confirmation: UploadConfirmation
    if (upload.upload_kind === 'PHOTO') {
      const attachmentId = required(upload.destination_entity_id, 'Prepared attachment destination is invalid')
      await transaction.execute({
        sql: `INSERT INTO work_order_attachments (
                id, work_order_id, work_order_task_id, file_url, category, r2_key, content_type, file_size, checksum, confirmed_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          attachmentId, input.workOrderId, upload.work_order_task_id, storage.publicUrl(upload.r2_key), upload.category,
          upload.r2_key, upload.content_type, integer(upload.file_size), provenanceChecksum, confirmedAt,
        ],
      })
      confirmation = { upload_id: upload.id, kind: 'PHOTO', attachment_id: attachmentId }
    } else if (upload.upload_kind === 'SIGNATURE') {
      const signatureId = createId()
      const existing = (await transaction.execute({
        sql: 'SELECT id FROM work_order_signatures WHERE work_order_id = ? LIMIT 1', args: [input.workOrderId],
      })).rows[0]
      if (existing) throw new UploadServiceError('A signature is already confirmed for this work order', 409)
      await transaction.execute({
        sql: `INSERT INTO work_order_signatures (
                id, work_order_id, signer_name, signer_title, r2_key, signed_at, confirmed_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [signatureId, input.workOrderId, '', null, upload.r2_key, confirmedAt, confirmedAt],
      })
      confirmation = { upload_id: upload.id, kind: 'SIGNATURE', signature_id: signatureId }
    } else {
      throw new UploadServiceError('Prepared upload kind is invalid', 409)
    }
    const marked = await transaction.execute({
      sql: `UPDATE mobile_uploads
            SET completed_at = ?, confirmed_at = ?, checksum = ?
            WHERE id = ? AND user_id = ? AND device_id IS ? AND work_order_id = ?
              AND completed_at IS NULL AND confirmed_at IS NULL`,
      args: [confirmedAt, confirmedAt, provenanceChecksum, upload.id, input.userId, input.deviceId, input.workOrderId],
    })
    if (marked.rowsAffected !== 1) throw new UploadServiceError('Upload was already confirmed', 409)
    await transaction.commit()
    return confirmation
  } catch (error) {
    if (!transaction.closed) await transaction.rollback()
    throw error
  } finally {
    if (!transaction.closed) transaction.close()
  }
}

export async function cleanupExpiredUploads(input: {
  client?: Database
  storage?: UploadStorage
  now?: () => Date
  limit?: number
} = {}): Promise<{ deleted: number }> {
  const client = input.client ?? (await database())
  const storage = input.storage ?? r2UploadStorage
  const now = (input.now ?? (() => new Date()))().toISOString()
  const limit = Math.max(1, Math.min(input.limit ?? 100, 500))
  const rows = (await client.execute({
    sql: `SELECT id, r2_key FROM mobile_uploads
          WHERE expires_at <= ? AND completed_at IS NULL AND confirmed_at IS NULL LIMIT ?`, args: [now, limit],
  })).rows
  let deleted = 0
  for (const row of rows) {
    if (typeof row.id !== 'string' || typeof row.r2_key !== 'string') continue
    try {
      await storage.deleteObject({ key: row.r2_key, bucket: storage.bucket })
    } catch (error) {
      if (!isMissingObject(error)) continue
    }
    const result = await client.execute({
      sql: 'DELETE FROM mobile_uploads WHERE id = ? AND completed_at IS NULL AND confirmed_at IS NULL AND expires_at <= ?',
      args: [row.id, now],
    })
    if (result.rowsAffected !== 1) continue
    deleted += 1
  }
  return { deleted }
}

function validateDeclaration(input: PrepareUploadInput): void {
  if (!nonEmpty(input.workOrderId)) throw new UploadServiceError('work_order_id is required')
  if (!ALLOWED_CONTENT_TYPES.has(input.contentType)) throw new UploadServiceError('Unsupported upload content type')
  if (!Number.isSafeInteger(input.fileSize) || input.fileSize <= 0) throw new UploadServiceError('Upload size must be a positive integer')
  if (input.fileSize > MAX_UPLOAD_BYTES) throw new UploadServiceError('Upload exceeds the 15 MiB limit')
  if (input.kind === 'PHOTO') {
    if (input.category !== null && !PHOTO_CATEGORIES.has(input.category)) throw new UploadServiceError('Invalid photo category')
    return
  }
  if (input.kind === 'SIGNATURE' && input.taskId === null && input.category === null) return
  throw new UploadServiceError('Signature uploads cannot include a task or category')
}

function validatePreparedProvenance(upload: PreparedRow, workOrderId: string): void {
  const validPhoto = upload.upload_kind === 'PHOTO' &&
    upload.destination_entity_type === 'WORK_ORDER_ATTACHMENT' &&
    typeof upload.destination_entity_id === 'string' && upload.destination_entity_id.length > 0 &&
    (upload.category === null || PHOTO_CATEGORIES.has(upload.category))
  const validSignature = upload.upload_kind === 'SIGNATURE' &&
    upload.destination_entity_type === 'WORK_ORDER_SIGNATURE' &&
    upload.destination_entity_id === workOrderId && upload.work_order_task_id === null && upload.category === null
  if (!validPhoto && !validSignature) throw new UploadServiceError('Prepared upload provenance is invalid', 409)
}

async function preparedUpload(client: Queryable, input: ConfirmUploadInput): Promise<PreparedRow> {
  const result = await client.execute({
    sql: `SELECT id, user_id, device_id, work_order_id, work_order_task_id, r2_key, content_type, file_size,
                 checksum, upload_kind, category, destination_entity_type, destination_entity_id, expires_at,
                 completed_at, confirmed_at
          FROM mobile_uploads
          WHERE id = ? AND user_id = ? AND device_id IS ? AND work_order_id = ?`,
    args: [input.uploadId, input.userId, input.deviceId, input.workOrderId],
  })
  const upload = result.rows[0] as unknown as PreparedRow | undefined
  if (!upload) throw new UploadServiceError('Prepared upload was not found', 404)
  return upload
}

async function alreadyConfirmed(client: Queryable, upload: PreparedRow): Promise<UploadConfirmation> {
  if (upload.upload_kind === 'PHOTO') {
    const attachment = (await client.execute({
      sql: 'SELECT id FROM work_order_attachments WHERE id = ? AND work_order_id = ? LIMIT 1',
      args: [upload.destination_entity_id, upload.work_order_id],
    })).rows[0]
    if (attachment && typeof attachment.id === 'string') return { upload_id: upload.id, kind: 'PHOTO', attachment_id: attachment.id }
  }
  if (upload.upload_kind === 'SIGNATURE') {
    const signature = (await client.execute({
      sql: 'SELECT id FROM work_order_signatures WHERE work_order_id = ? AND r2_key = ? LIMIT 1',
      args: [upload.work_order_id, upload.r2_key],
    })).rows[0]
    if (signature && typeof signature.id === 'string') return { upload_id: upload.id, kind: 'SIGNATURE', signature_id: signature.id }
  }
  throw new UploadServiceError('Confirmed upload provenance is invalid', 409)
}

async function requireActiveOwnedOrder(client: Queryable, workOrderId: string, userId: string): Promise<void> {
  const order = (await client.execute({
    sql: `SELECT id FROM work_orders
          WHERE id = ? AND assigned_technician_id = ? AND status IN ('assigned', 'in_progress') LIMIT 1`,
    args: [workOrderId, userId],
  })).rows[0]
  if (!order) throw new UploadServiceError('Work order is not assigned to this technician', 403)
}

async function requireOrderTask(client: Queryable, taskId: string, workOrderId: string): Promise<void> {
  const task = (await client.execute({
    sql: 'SELECT id FROM work_order_tasks WHERE id = ? AND work_order_id = ? LIMIT 1', args: [taskId, workOrderId],
  })).rows[0]
  if (!task) throw new UploadServiceError('Task does not belong to this work order', 409)
}

function pathSafeSegment(value: string): string {
  return encodeURIComponent(value)
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function integer(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new UploadServiceError('Prepared upload metadata is invalid', 409)
  return parsed
}

function required(value: string | null, message: string): string {
  if (!value) throw new UploadServiceError(message, 409)
  return value
}

function nonEmpty(value: string): boolean {
  return value.trim().length > 0
}

function isMissingObject(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const details = error as Error & { $metadata?: { httpStatusCode?: unknown }; Code?: unknown; code?: unknown }
  return details.name === 'NotFound' || details.Code === 'NoSuchKey' || details.code === 'NoSuchKey' ||
    details.$metadata?.httpStatusCode === 404
}

async function database(): Promise<Database> {
  const databaseModule = await import('@/lib/db')
  return databaseModule.db
}
