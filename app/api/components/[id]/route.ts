import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params
    const { name, model, sap_part_code, description, functionality, maintenance_criteria, risks, is_critical, estimated_cost, brand, is_active } = await request.json()

    if (!name || !model) {
      return NextResponse.json(
        { success: false, message: 'Nombre y modelo son requeridos' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: `UPDATE components SET
        name = ?, model = ?, sap_part_code = ?, description = ?,
        functionality = ?, maintenance_criteria = ?, risks = ?,
        is_critical = ?, estimated_cost = ?, brand = ?, is_active = ?
      WHERE id = ?`,
      args: [
        name, model,
        sap_part_code || null, description || null,
        functionality || null,
        maintenance_criteria ? JSON.stringify(maintenance_criteria) : null,
        risks ? JSON.stringify(risks) : null,
        is_critical ? 1 : 0,
        estimated_cost ?? null,
        brand || 'Schindler',
        is_active ? 1 : 0,
        id
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente actualizado exitosamente',
    })
  } catch (error) {
    console.error('Error updating component:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al actualizar componente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params

    const usageResult = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM equipment_components WHERE component_id = ?',
      args: [id]
    })

    if (Number((usageResult.rows[0] as any)?.count ?? 0) > 0) {
      return NextResponse.json({
        success: false,
        message: 'No se puede eliminar el componente porque está asignado a uno o más equipos'
      }, { status: 409 })
    }

    await db.execute({
      sql: 'DELETE FROM components WHERE id = ?',
      args: [id]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente eliminado exitosamente',
    })
  } catch (error) {
    console.error('Error deleting component:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al eliminar componente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
