import { mobileErrorResponse, MobileRequestError, requireMobileSession } from '@/lib/mobile/http'
import { pullChanges } from '@/lib/mobile/sync/pull-service'
import { parsePullCursor } from '@/lib/mobile/validation'

export const runtime = 'nodejs'

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireMobileSession(request)
    const cursor = parsePullCursor(new URL(request.url).searchParams.get('cursor'))
    if (!cursor.ok) throw new MobileRequestError(cursor.error)

    return noStore(Response.json(await pullChanges({ userId: session.userId, cursor: cursor.value })))
  } catch (error) {
    return noStore(mobileErrorResponse(error))
  }
}

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store')
  return response
}
