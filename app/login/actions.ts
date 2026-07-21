'use server'

import { db } from '@/lib/db'
import { createWebSession, revokeWebSession } from '@/lib/auth/web-session'
import { isSameOriginHeaders } from '@/lib/auth/guards'
import { isPasswordHash, verifyPassword } from '@/lib/mobile/security/passwords'
import { cookies, headers } from 'next/headers'

const DUMMY_PASSWORD_HASH = 'scrypt$16384$8$1$k269TlqDldhrBRFJm2A9-g$rEKuc_nlyzN72ybjaRREHhhBv8594EHEtS7k0ywhdJc'

export async function loginAction(formData: FormData) {
  if (!isSameOriginHeaders(await headers())) {
    return { success: false, message: 'Solicitud no autorizada' }
  }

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
      sql: 'SELECT id, full_name, email, role, password, is_active FROM users WHERE email = ? LIMIT 1',
      args: [email]
    })

    const user = result.rows[0] as Record<string, unknown> | undefined
    const passwordHash = user && isActive(user.is_active) && isPasswordHash(user.password)
      ? user.password
      : DUMMY_PASSWORD_HASH
    const validPassword = await verifyPassword(password, passwordHash)

    if (!user || !isActive(user.is_active) || !isPasswordHash(user.password) || !validPassword) {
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

function isActive(value: unknown): boolean {
  return value === 1 || value === '1' || value === true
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
