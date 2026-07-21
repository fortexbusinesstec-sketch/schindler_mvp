import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { equipment_id, component_id, installation_date, current_status, remaining_life_months, last_inspection_date } = await request.json()

    if (!equipment_id || !component_id) {
      return NextResponse.json(
        { success: false, message: 'Equipo y componente son requeridos' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()

    await db.execute({
      sql: `INSERT INTO equipment_components (id, equipment_id, component_id, installation_date, current_status, remaining_life_months, last_inspection_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, equipment_id, component_id,
        installation_date || null,
        current_status || 'OK',
        remaining_life_months ?? null,
        last_inspection_date || null,
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente vinculado al equipo exitosamente',
      data: { id }
    })
  } catch (error) {
    console.error('Error linking component to equipment:', error)
    return NextResponse.json(
      { success: false, message: 'Error al vincular componente', error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id, installation_date, current_status, remaining_life_months, last_inspection_date } = await request.json()

    if (!id) {
      return NextResponse.json(
        { success: false, message: 'ID es requerido' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: `UPDATE equipment_components SET
        installation_date = ?, current_status = ?,
        remaining_life_months = ?, last_inspection_date = ?
      WHERE id = ?`,
      args: [
        installation_date || null,
        current_status || 'OK',
        remaining_life_months ?? null,
        last_inspection_date || null,
        id
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente de equipo actualizado exitosamente',
    })
  } catch (error) {
    console.error('Error updating equipment component:', error)
    return NextResponse.json(
      { success: false, message: 'Error al actualizar componente del equipo', error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json(
        { success: false, message: 'ID es requerido' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: 'DELETE FROM equipment_components WHERE id = ?',
      args: [id]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente removido del equipo',
    })
  } catch (error) {
    console.error('Error removing equipment component:', error)
    return NextResponse.json(
      { success: false, message: 'Error al remover componente del equipo', error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
