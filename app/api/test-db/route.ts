import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    // Probar conexión simple
    const result = await db.execute({
      sql: 'SELECT 1 as test',
      args: []
    });

    return NextResponse.json({
      success: true,
      message: 'Conexión a base de datos exitosa',
      result: result.rows[0]
    });
  } catch (error) {
    console.error('Error de conexión:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error de conexión a base de datos',
        error: error instanceof Error ? error.message : 'Unknown error',
        details: error instanceof Error ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}
