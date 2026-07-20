import { AuthService } from '@/lib/mobile/auth/auth-service'
import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'
import { mobileErrorResponse, MobileRequestError, readJson } from '@/lib/mobile/http'
import { parseLoginRequest } from '@/lib/mobile/validation'

export const runtime = 'nodejs'

export async function POST(request: Request): Promise<Response> {
  try {
    const parsed = parseLoginRequest(await readJson(request))
    if (!parsed.ok) throw new MobileRequestError(parsed.error)

    const auth = new AuthService(new SqlSessionRepository())
    return Response.json(await auth.login(parsed.value))
  } catch (error) {
    return mobileErrorResponse(error)
  }
}
