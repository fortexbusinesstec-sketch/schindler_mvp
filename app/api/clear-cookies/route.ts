import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function GET() {
  try {
    const cookieStore = await cookies();
    
    // Eliminar todas las cookies de autenticación
    cookieStore.delete('user_id');
    cookieStore.delete('user_role');
    cookieStore.delete('user_name');
    
    return NextResponse.json({
      success: true,
      message: 'Cookies limpiadas exitosamente',
      action: 'redirigir_al_login'
    });
  } catch (error) {
    console.error('Error limpiando cookies:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error limpiando cookies',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
