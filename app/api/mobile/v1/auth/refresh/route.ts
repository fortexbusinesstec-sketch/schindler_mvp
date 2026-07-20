import { AuthService } from '@/lib/mobile/auth/auth-service'
import { SqlSessionRepository } from '@/lib/mobile/auth/session-repository'
import { mobileErrorResponse, readJson, requireRefreshToken } from '@/lib/mobile/http'

export const runtime = 'nodejs'

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = new AuthService(new SqlSessionRepository())
    return Response.json(await auth.refresh(requireRefreshToken(await readJson(request))))
  } catch (error) {
    return mobileErrorResponse(error)
  }
}
