import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params

    const equipResult = await db.execute({
      sql: 'SELECT id FROM equipment WHERE cost_center_id = ?',
      args: [id]
    })

    const equipmentIds = equipResult.rows.map((r: any) => r.id)

    if (equipmentIds.length > 0) {
      const placeholders = equipmentIds.map(() => '?').join(',')
      const usageResult = await db.execute({
        sql: `SELECT COUNT(*) as count FROM work_orders WHERE equipment_id IN (${placeholders})`,
        args: equipmentIds
      })
      const usageCount = Number((usageResult.rows[0] as any)?.count ?? 0)

      if (usageCount > 0) {
        return NextResponse.json({
          success: false,
          message: 'No se puede eliminar el centro de costo porque tiene equipos asociados a órdenes de trabajo'
        }, { status: 409 })
      }
    }

    for (const eqId of equipmentIds) {
      await db.execute({
        sql: 'DELETE FROM equipment WHERE id = ?',
        args: [eqId]
      })
    }

    await db.execute({
      sql: 'DELETE FROM cost_center WHERE id = ?',
      args: [id]
    })

    return NextResponse.json({
      success: true,
      message: 'Centro de costo y sus equipos eliminados exitosamente',
    })
  } catch (error) {
    console.error('Error deleting cost center:', error)
    return NextResponse.json({
      success: false,
      message: 'Error al eliminar centro de costo',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params
    const { name, address, district, contact_phone } = await request.json()

    if (!name || !address) {
      return NextResponse.json(
        { success: false, message: 'Nombre y dirección son requeridos' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: 'UPDATE cost_center SET name = ?, address = ?, district = ?, contact_phone = ? WHERE id = ?',
      args: [name, address, district || null, contact_phone || null, id]
    })

    return NextResponse.json({
      success: true,
      message: 'Centro de costo actualizado exitosamente',
    })
  } catch (error) {
    console.error('Error updating cost center:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al actualizar centro de costo',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
