import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const result = await db.execute({
      sql: 'SELECT id, name, model, sap_part_code, description, functionality, maintenance_criteria, risks, is_critical, estimated_cost, brand, is_active FROM components ORDER BY name ASC',
      args: []
    })

    const modelsResult = await db.execute({
      sql: 'SELECT id, description FROM model ORDER BY description ASC',
      args: []
    })

    return NextResponse.json({
      success: true,
      data: {
        components: result.rows.map((r: any) => {
          let maintenance_criteria = {}
          let risks = {}
          try { maintenance_criteria = r.maintenance_criteria ? JSON.parse(r.maintenance_criteria) : {} } catch { maintenance_criteria = {} }
          try { risks = r.risks ? JSON.parse(r.risks) : {} } catch { risks = {} }
          return {
            id: r.id,
            name: r.name,
            model: r.model || '',
            sap_part_code: r.sap_part_code || '',
            description: r.description || '',
            functionality: r.functionality || '',
            maintenance_criteria,
            risks,
            is_critical: Boolean(r.is_critical),
            estimated_cost: r.estimated_cost ?? null,
            brand: r.brand || 'Schindler',
            is_active: Boolean(r.is_active),
          }
        }),
        models: modelsResult.rows,
      }
    })
  } catch (error) {
    console.error('Error fetching components:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener componentes' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { name, model, sap_part_code, description, functionality, maintenance_criteria, risks, is_critical, estimated_cost, brand } = await request.json()

    if (!name || !model) {
      return NextResponse.json(
        { success: false, message: 'Nombre y modelo son requeridos' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()

    await db.execute({
      sql: 'INSERT INTO components (id, name, model, sap_part_code, description, functionality, maintenance_criteria, risks, is_critical, estimated_cost, brand, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
      args: [
        id, name, model,
        sap_part_code || null, description || null, functionality || null,
        maintenance_criteria ? JSON.stringify(maintenance_criteria) : null,
        risks ? JSON.stringify(risks) : null,
        is_critical ? 1 : 0,
        estimated_cost ?? null,
        brand || 'Schindler'
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Componente creado exitosamente',
      data: { id }
    })
  } catch (error) {
    console.error('Error creating component:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al crear componente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
