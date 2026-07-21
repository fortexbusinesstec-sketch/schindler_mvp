import { mobileErrorResponse, MobileRequestError, requireMobileSession } from '@/lib/mobile/http'
import { prepareUpload, UploadServiceError, type PrepareUploadInput, type UploadKind } from '@/lib/mobile/uploads/upload-service'

export const runtime = 'nodejs'

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireMobileSession(request)
    const declaration = parsePrepare(await readBoundedJson(request))
    const prepared = await prepareUpload({ ...declaration, userId: session.userId, deviceId: session.deviceId })
    return noStore(Response.json(prepared, { status: 201 }))
  } catch (error) {
    return noStore(uploadErrorResponse(error))
  }
}

function parsePrepare(value: unknown): Omit<PrepareUploadInput, 'userId' | 'deviceId'> {
  if (!recordWithOnly(value, ['work_order_id', 'task_id', 'category', 'kind', 'content_type', 'file_size', 'checksum'])) {
    throw new MobileRequestError('Invalid upload preparation request')
  }
  if (
    !nonEmptyString(value.work_order_id) || !nullableString(value.task_id) || !nullableString(value.category) ||
    (value.kind !== 'PHOTO' && value.kind !== 'SIGNATURE') || typeof value.content_type !== 'string' ||
    typeof value.file_size !== 'number' || !Number.isSafeInteger(value.file_size) || !nullableString(value.checksum)
  ) {
    throw new MobileRequestError('Invalid upload preparation request')
  }
  return {
    workOrderId: value.work_order_id,
    taskId: value.task_id ?? null,
    category: value.category ?? null,
    kind: value.kind as UploadKind,
    contentType: value.content_type,
    fileSize: value.file_size,
    checksum: value.checksum ?? null,
  }
}

function uploadErrorResponse(error: unknown): Response {
  if (!(error instanceof UploadServiceError)) return mobileErrorResponse(error)
  const code = error.status === 403 ? 'FORBIDDEN' : error.status === 404 ? 'NOT_FOUND' : error.status === 409 ? 'CONFLICT' : 'INVALID_REQUEST'
  return Response.json({ error: { code, message: error.message } }, { status: error.status })
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const length = request.headers.get('content-length')
  if (length !== null && (!/^[0-9]+$/.test(length) || Number(length) > 64 * 1024)) {
    throw new MobileRequestError('Request body must not exceed 64 KiB')
  }
  const body = await boundedBody(request)
  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown
  } catch {
    throw new MobileRequestError('Invalid JSON body')
  }
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0
  try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 64 * 1024) { await reader.cancel(); throw new MobileRequestError('Request body must not exceed 64 KiB') }; chunks.push(value) } } finally { reader.releaseLock() }
  const result = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength }; return result
}

function recordWithOnly(value: unknown, keys: string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).every((key) => keys.includes(key))
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function nullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string'
}

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}
