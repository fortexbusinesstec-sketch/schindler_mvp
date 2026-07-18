import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    // Verificar conexión y usuarios
    const result = await db.execute({
      sql: 'SELECT id, full_name, email, role, password FROM users LIMIT 10',
      args: []
    });

    return NextResponse.json({
      success: true,
      message: 'Base de datos conectada correctamente',
      users: result.rows,
      userCount: result.rows.length
    });
  } catch (error) {
    console.error('Error verificando base de datos:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error conectando a la base de datos',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
