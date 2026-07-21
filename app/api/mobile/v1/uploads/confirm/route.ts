import { mobileErrorResponse, MobileRequestError, requireMobileSession } from '@/lib/mobile/http'
import { confirmUpload, UploadServiceError } from '@/lib/mobile/uploads/upload-service'

export const runtime = 'nodejs'

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireMobileSession(request)
    const input = parseConfirmation(await readBoundedJson(request))
    const confirmed = await confirmUpload({
      userId: session.userId,
      deviceId: session.deviceId,
      workOrderId: input.workOrderId,
      uploadId: input.uploadId,
    })
    return noStore(Response.json(confirmed))
  } catch (error) {
    return noStore(uploadErrorResponse(error))
  }
}

function parseConfirmation(value: unknown): { workOrderId: string; uploadId: string } {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => key !== 'work_order_id' && key !== 'upload_id') ||
    typeof value.work_order_id !== 'string' || !value.work_order_id.trim() ||
    typeof value.upload_id !== 'string' || !value.upload_id.trim()
  ) {
    throw new MobileRequestError('Invalid upload confirmation request')
  }
  return { workOrderId: value.work_order_id, uploadId: value.upload_id }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}
