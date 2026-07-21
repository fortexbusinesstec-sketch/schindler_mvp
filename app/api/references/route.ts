import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

const ALLOWED_TABLES = [
  'type_equipment',
  'model',
  'operation_mode',
  'environment',
  'control_type',
] as const

type TableName = typeof ALLOWED_TABLES[number]

function validateTable(table: string | null): table is TableName {
  return table !== null && ALLOWED_TABLES.includes(table as TableName)
}

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const table = searchParams.get('table')

    if (!validateTable(table)) {
      return NextResponse.json(
        { success: false, message: 'Tabla no válida' },
        { status: 400 }
      )
    }

    const result = await db.execute({
      sql: `SELECT id, description FROM ${table} ORDER BY description ASC`,
      args: []
    })

    return NextResponse.json({ success: true, data: result.rows })
  } catch (error) {
    console.error('Error fetching references:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener datos' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const table = searchParams.get('table')
    const { description } = await request.json()

    if (!validateTable(table)) {
      return NextResponse.json(
        { success: false, message: 'Tabla no válida' },
        { status: 400 }
      )
    }

    if (!description || !description.trim()) {
      return NextResponse.json(
        { success: false, message: 'Descripción requerida' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()

    await db.execute({
      sql: `INSERT INTO ${table} (id, description) VALUES (?, ?)`,
      args: [id, description.trim()]
    })

    return NextResponse.json({
      success: true,
      message: 'Registro creado exitosamente',
      data: { id, description: description.trim() }
    })
  } catch (error) {
    console.error('Error creating reference:', error)
    return NextResponse.json(
      { success: false, message: 'Error al crear registro' },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const table = searchParams.get('table')
    const { id, description } = await request.json()

    if (!validateTable(table)) {
      return NextResponse.json(
        { success: false, message: 'Tabla no válida' },
        { status: 400 }
      )
    }

    if (!id || !description || !description.trim()) {
      return NextResponse.json(
        { success: false, message: 'ID y descripción requeridos' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: `UPDATE ${table} SET description = ? WHERE id = ?`,
      args: [description.trim(), id]
    })

    return NextResponse.json({
      success: true,
      message: 'Registro actualizado exitosamente'
    })
  } catch (error) {
    console.error('Error updating reference:', error)
    return NextResponse.json(
      { success: false, message: 'Error al actualizar registro' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const table = searchParams.get('table')
    const id = searchParams.get('id')

    if (!validateTable(table)) {
      return NextResponse.json(
        { success: false, message: 'Tabla no válida' },
        { status: 400 }
      )
    }

    if (!id) {
      return NextResponse.json(
        { success: false, message: 'ID requerido' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: `DELETE FROM ${table} WHERE id = ?`,
      args: [id]
    })

    return NextResponse.json({
      success: true,
      message: 'Registro eliminado exitosamente'
    })
  } catch (error) {
    console.error('Error deleting reference:', error)
    return NextResponse.json(
      { success: false, message: 'Error al eliminar registro' },
      { status: 500 }
    )
  }
}
