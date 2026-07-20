import { mobileErrorResponse, MobileRequestError, requireMobileSession } from '@/lib/mobile/http'
import { MobileSyncBusyError, pushMutations } from '@/lib/mobile/sync/push-service'
import { parsePushRequest } from '@/lib/mobile/validation'

export const runtime = 'nodejs'

const MAX_PUSH_BODY_BYTES = 1024 * 1024

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireMobileSession(request)
    const body = await readBoundedJson(request)
    const parsed = parsePushRequest(body)
    if (!parsed.ok) throw new MobileRequestError(parsed.error)

    const mutations = await pushMutations({
      userId: session.userId,
      deviceId: session.deviceId,
      mutations: parsed.value.mutations,
    })
    return noStore(Response.json({ mutations }))
  } catch (error) {
    if (error instanceof MobileSyncBusyError) {
      return noStore(Response.json({ error: { code: 'SYNC_BUSY', message: 'Synchronization is busy; retry shortly' } }, {
        status: 503,
        headers: { 'Retry-After': '1' },
      }))
    }
    return noStore(mobileErrorResponse(error))
  }
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const length = request.headers.get('content-length')
  if (length !== null && (!/^[0-9]+$/.test(length) || Number(length) > MAX_PUSH_BODY_BYTES)) {
    throw new MobileRequestError('Request body must not exceed 1 MiB')
  }
  const bytes = await readBodyWithinLimit(request)
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown
  } catch {
    throw new MobileRequestError('Invalid JSON body')
  }
}

async function readBodyWithinLimit(request: Request): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_PUSH_BODY_BYTES) {
        await reader.cancel('Request body exceeds maximum size')
        throw new MobileRequestError('Request body must not exceed 1 MiB')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body
}

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}
