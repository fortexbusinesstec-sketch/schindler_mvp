import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const { searchParams } = new URL(request.url)
    const scopeType = searchParams.get('scopeType')
    const scopeValue = searchParams.get('scopeValue')

    let query = `
      SELECT id, scope_type, scope_value, title, response_type, required,
             options_json, requires_photo, photo_category, order_index,
             template_version, priority, is_active, created_at, updated_at
      FROM task_templates
      WHERE 1=1
    `
    const args: unknown[] = []

    if (scopeType) {
      query += ` AND scope_type = ?`
      args.push(scopeType)
    }
    if (scopeValue) {
      query += ` AND scope_value = ?`
      args.push(scopeValue)
    }

    query += ` ORDER BY scope_type ASC, scope_value ASC, priority DESC, order_index ASC, id ASC`

    const result = await db.execute({ sql: query, args })

    const templates = result.rows.map((row) => ({
      id: row.id,
      scopeType: row.scope_type,
      scopeValue: row.scope_value,
      title: row.title,
      responseType: row.response_type,
      required: row.required === 1 || row.required === '1' || row.required === true,
      optionsJson: typeof row.options_json === 'string' ? row.options_json : '[]',
      requiresPhoto: row.requires_photo === 1 || row.requires_photo === '1' || row.requires_photo === true,
      photoCategory: row.photo_category,
      orderIndex: Number(row.order_index ?? 0),
      templateVersion: Number(row.template_version ?? 1),
      priority: Number(row.priority ?? 0),
      isActive: row.is_active === 1 || row.is_active === '1' || row.is_active === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))

    return NextResponse.json({ success: true, data: templates })
  } catch (error) {
    console.error('Error fetching task templates:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener plantillas de tareas' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const body = await request.json()
    const {
      scopeType,
      scopeValue,
      title,
      responseType = 'TEXT',
      required = false,
      optionsJson = '[]',
      requiresPhoto = false,
      photoCategory = null,
      orderIndex = 0,
      priority = 0,
    } = body

    if (!scopeType || !scopeValue || !title) {
      return NextResponse.json(
        { success: false, message: 'scopeType, scopeValue y title son obligatorios' },
        { status: 400 }
      )
    }

    const validScopes = ['COMPONENT', 'EMERGENCY_TYPE', 'WORK_ORDER_TYPE']
    if (!validScopes.includes(scopeType)) {
      return NextResponse.json(
        { success: false, message: 'scopeType no es válido' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    await db.execute({
      sql: `INSERT INTO task_templates (
        id, scope_type, scope_value, title, response_type, required,
        options_json, requires_photo, photo_category, order_index,
        template_version, priority, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
      args: [
        id,
        scopeType,
        scopeValue,
        title,
        responseType,
        required ? 1 : 0,
        typeof optionsJson === 'string' ? optionsJson : JSON.stringify(optionsJson),
        requiresPhoto ? 1 : 0,
        photoCategory,
        Number(orderIndex),
        Number(priority),
        now,
        now,
      ],
    })

    return NextResponse.json({ success: true, data: { id } }, { status: 201 })
  } catch (error) {
    console.error('Error creating task template:', error)
    return NextResponse.json(
      { success: false, message: 'Error al crear plantilla de tarea' },
      { status: 500 }
    )
  }
}
