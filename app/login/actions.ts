'use server'

import { db } from '@/lib/db'
import { createWebSession, revokeWebSession } from '@/lib/auth/web-session'
import { isSameOriginHeaders } from '@/lib/auth/guards'
import { isPasswordHash, verifyPassword } from '@/lib/mobile/security/passwords'
import { cookies, headers } from 'next/headers'

export async function loginAction(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return {
      success: false,
      message: 'Por favor, complete todos los campos'
    }
  }

  try {
    const result = await db.execute({
      sql: 'SELECT id, full_name, email, role, password FROM users WHERE email = ? AND is_active = 1',
      args: [email]
    })

    if (result.rows.length === 0) {
      return {
        success: false,
        message: 'Credenciales incorrectas'
      }
    }

    const user = result.rows[0] as Record<string, unknown>

    if (!isPasswordHash(user.password) || !(await verifyPassword(password, user.password))) {
      return {
        success: false,
        message: 'Credenciales incorrectas'
      }
    }

    await createWebSession(String(user.id))
    const cookieStore = await cookies()
    cookieStore.delete('user_id')
    cookieStore.delete('user_role')
    cookieStore.delete('user_name')

    return {
      success: true,
      message: 'Inicio de sesión exitoso',
      user: {
        id: String(user.id),
        full_name: String(user.full_name),
        email: String(user.email),
        role: String(user.role)
      }
    }
  } catch {
    console.error('Error during login')
    return {
      success: false,
      message: 'Error al iniciar sesión. Intente nuevamente.'
    }
  }
}

export async function logoutAction() {
  if (!isSameOriginHeaders(await headers())) {
    return { success: false, message: 'Solicitud no autorizada' }
  }

  await revokeWebSession()
  const cookieStore = await cookies()
  cookieStore.delete('user_id')
  cookieStore.delete('user_role')
  cookieStore.delete('user_name')

  return {
    success: true,
    message: 'Sesión cerrada correctamente'
  }
}
