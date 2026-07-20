'use server'

import { db } from '@/lib/db'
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
    console.log('Login attempt for email:', email, 'from login action');
    
    // Buscar usuario por email
    const result = await db.execute({
      sql: 'SELECT * FROM users WHERE email = ? AND is_active = 1',
      args: [email]
    })

    console.log('Users found:', result.rows.length);

    if (result.rows.length === 0) {
      console.log('No user found with email:', email);
      return {
        success: false,
        message: 'Credenciales incorrectas'
      }
    }

    const user = result.rows[0] as any
    console.log('User found:', { id: user.id, email: user.email, role: user.role, passwordLength: user.password.length });

    // Verificar contraseña (texto plano como solicitado)
    if (user.password !== password) {
      console.log('Password mismatch for user:', email);
      return {
        success: false,
        message: 'Credenciales incorrectas'
      }
    }

    console.log('Password correct, setting cookies for user:', user.id);

    // Establecer cookie de sesión
    const cookieStore = await cookies()
    cookieStore.set('user_id', user.id)
    cookieStore.set('user_role', user.role)
    cookieStore.set('user_name', user.full_name)

    console.log('Cookies set successfully');

    return {
      success: true,
      message: 'Inicio de sesión exitoso',
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
      }
    }
  } catch (error) {
    console.error('Error during login:', error);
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
