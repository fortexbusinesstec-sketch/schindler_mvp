'use server'

import { db } from '@/lib/db'
import { isPasswordHash, verifyPassword } from '@/lib/mobile/security/passwords'
import { cookies } from 'next/headers'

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

    const cookieStore = await cookies()
    const cookieOptions = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 60 * 60,
    }
    cookieStore.set('user_id', String(user.id), cookieOptions)
    cookieStore.set('user_role', String(user.role), cookieOptions)
    cookieStore.set('user_name', String(user.full_name), cookieOptions)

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
  const cookieStore = await cookies()
  cookieStore.delete('user_id')
  cookieStore.delete('user_role')
  cookieStore.delete('user_name')

  return {
    success: true,
    message: 'Sesión cerrada correctamente'
  }
}
