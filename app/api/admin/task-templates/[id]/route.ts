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
    const body = await request.json()
    const {
      title,
      responseType,
      required,
      optionsJson,
      requiresPhoto,
      photoCategory,
      orderIndex,
      priority,
      isActive,
    } = body

    const existing = await db.execute({
      sql: `SELECT id, template_version FROM task_templates WHERE id = ?`,
      args: [id],
    })

    if (existing.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Plantilla no encontrada' },
        { status: 404 }
      )
    }

    const currentVersion = Number(existing.rows[0].template_version ?? 1)
    const newVersion = currentVersion + 1
    const now = new Date().toISOString()

    await db.execute({
      sql: `UPDATE task_templates SET
        title = COALESCE(?, title),
        response_type = COALESCE(?, response_type),
        required = CASE WHEN ? IS NOT NULL THEN ? ELSE required END,
        options_json = COALESCE(?, options_json),
        requires_photo = CASE WHEN ? IS NOT NULL THEN ? ELSE requires_photo END,
        photo_category = ?,
        order_index = COALESCE(?, order_index),
        priority = COALESCE(?, priority),
        is_active = CASE WHEN ? IS NOT NULL THEN ? ELSE is_active END,
        template_version = ?,
        updated_at = ?
      WHERE id = ?`,
      args: [
        title ?? null,
        responseType ?? null,
        required !== undefined ? 1 : null,
        required ? 1 : 0,
        optionsJson !== undefined ? (typeof optionsJson === 'string' ? optionsJson : JSON.stringify(optionsJson)) : null,
        requiresPhoto !== undefined ? 1 : null,
        requiresPhoto ? 1 : 0,
        photoCategory ?? null,
        orderIndex !== undefined ? Number(orderIndex) : null,
        priority !== undefined ? Number(priority) : null,
        isActive !== undefined ? 1 : null,
        isActive ? 1 : 0,
        newVersion,
        now,
        id,
      ],
    })

    return NextResponse.json({ success: true, data: { id, templateVersion: newVersion } })
  } catch (error) {
    console.error('Error updating task template:', error)
    return NextResponse.json(
      { success: false, message: 'Error al actualizar plantilla de tarea' },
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
    const now = new Date().toISOString()

    await db.execute({
      sql: `UPDATE task_templates SET is_active = 0, updated_at = ? WHERE id = ?`,
      args: [now, id],
    })

    return NextResponse.json({ success: true, message: 'Plantilla desactivada correctamente' })
  } catch (error) {
    console.error('Error deactivating task template:', error)
    return NextResponse.json(
      { success: false, message: 'Error al desactivar plantilla de tarea' },
      { status: 500 }
    )
  }
}
