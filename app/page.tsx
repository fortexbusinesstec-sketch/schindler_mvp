import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function Home() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value

  // Si el usuario ya está autenticado, redirigir al dashboard
  if (userId) {
    console.log("User already authenticated, redirecting to dashboard:", userId);
    redirect('/dashboard')
  }

  // Si no está autenticado, redirigir al login
  console.log("No user authenticated, redirecting to login");
  redirect('/login')
}
