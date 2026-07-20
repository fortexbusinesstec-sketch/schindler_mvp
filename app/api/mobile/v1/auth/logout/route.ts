import { AuthService } from '@/lib/mobile/auth/auth-service'
import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'
import { mobileErrorResponse, requireMobileSession } from '@/lib/mobile/http'

export const runtime = 'nodejs'

export async function POST(request: Request): Promise<Response> {
  try {
    const repository = new SqlSessionRepository()
    const session = await requireMobileSession(request, repository)
    const familyId = session.sessionId.slice('access:'.length)
    await new AuthService(repository).logout({ id: session.sessionId, familyId })
    return Response.json({ success: true })
  } catch (error) {
    return mobileErrorResponse(error)
  }
}
