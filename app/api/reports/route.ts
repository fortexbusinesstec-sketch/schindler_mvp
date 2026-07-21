import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';

export async function GET(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
    try {
      const result = await db.execute({
        sql: 'SELECT id, work_order_id, title, created_at FROM reports ORDER BY created_at DESC',
        args: [],
      });

      const reports = result.rows.map((row: any) => ({
        id: row.id,
        work_order_id: row.work_order_id,
        title: row.title,
        created_at: row.created_at,
      }));

      return NextResponse.json(reports);
    } catch {
      // Si la tabla reports no existe aún, retornar lista vacía limpia
      return NextResponse.json([]);
    }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { work_order_id, title, notes } = await request.json();

    if (!work_order_id || !title) {
      return NextResponse.json({ error: 'Faltan campos requeridos' }, { status: 400 });
    }

    const id = crypto.randomUUID();

    await db.execute({
      sql: 'INSERT INTO reports (id, work_order_id, title, notes) VALUES (?, ?, ?, ?)',
      args: [id, work_order_id, title, notes || ''],
    });

    return NextResponse.json({ id, message: 'Informe creado exitosamente' }, { status: 201 });
  } catch (error) {
    console.error('Error creating report:', error);
    return NextResponse.json({ error: 'Error al crear el informe' }, { status: 500 });
  }
}
