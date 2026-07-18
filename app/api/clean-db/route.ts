import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function DELETE() {
  try {
    // Borrar datos en orden reverse para evitar violaciones de llaves foráneas
    await db.execute('DELETE FROM work_order_attachments');
    await db.execute('DELETE FROM work_order_task_components');
    await db.execute('DELETE FROM work_order_tasks');
    await db.execute('DELETE FROM work_order_equipments');
    await db.execute('DELETE FROM work_orders');
    await db.execute('DELETE FROM equipment');
    await db.execute('DELETE FROM cost_center');
    await db.execute('DELETE FROM client');
    await db.execute('DELETE FROM components');
    await db.execute('DELETE FROM maintenance_plans');
    await db.execute('DELETE FROM users');
    await db.execute('DELETE FROM model');
    await db.execute('DELETE FROM type_equipment');

    return NextResponse.json({
      success: true,
      message: 'Base de datos limpiada exitosamente'
    });
  } catch (error) {
    console.error('Error limpiando base de datos:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error limpiando base de datos',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
