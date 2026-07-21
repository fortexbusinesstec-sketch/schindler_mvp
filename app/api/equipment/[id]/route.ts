import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params

    const result = await db.execute({
      sql: `SELECT 
        e.id, e.cost_center_id, e.code_sap_equipment, e.fabric_code,
        e.type_equipment_id, e.model_id, e.operation_mode_id,
        e.environment_id, e.control_type_id, e.capacity_kg, e.speed_ms,
        e.stops, e.accesses, e.floors, e.basements, e.status,
        te.description as type_description,
        m.description as model_description,
        om.description as operation_mode_description,
        env.description as environment_description,
        ct.description as control_type_description
      FROM equipment e
      LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
      LEFT JOIN model m ON e.model_id = m.id
      LEFT JOIN operation_mode om ON e.operation_mode_id = om.id
      LEFT JOIN environment env ON e.environment_id = env.id
      LEFT JOIN control_type ct ON e.control_type_id = ct.id
      WHERE e.id = ?`,
      args: [id]
    })

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Equipo no encontrado' },
        { status: 404 }
      )
    }

    const eq = result.rows[0] as any

    return NextResponse.json({
      success: true,
      data: {
        id: eq.id,
        cost_center_id: eq.cost_center_id,
        code_sap_equipment: eq.code_sap_equipment,
        fabric_code: eq.fabric_code || '',
        type_equipment_id: eq.type_equipment_id || '',
        model_id: eq.model_id || '',
        operation_mode_id: eq.operation_mode_id || '',
        environment_id: eq.environment_id || '',
        control_type_id: eq.control_type_id || '',
        capacity_kg: eq.capacity_kg,
        speed_ms: eq.speed_ms,
        stops: eq.stops,
        accesses: eq.accesses,
        floors: eq.floors,
        basements: eq.basements,
        status: eq.status || 'OPERATIVO',
        type_description: eq.type_description || '',
        model_description: eq.model_description || '',
        operation_mode_description: eq.operation_mode_description || '',
        environment_description: eq.environment_description || '',
        control_type_description: eq.control_type_description || '',
      }
    })
  } catch (error) {
    console.error('Error fetching equipment:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener equipo' },
      { status: 500 }
    )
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
    const {
      code_sap_equipment,
      fabric_code,
      type_equipment_id,
      model_id,
      operation_mode_id,
      environment_id,
      control_type_id,
      capacity_kg,
      speed_ms,
      stops,
      accesses,
      floors,
      basements,
      status,
    } = await request.json()

    if (!code_sap_equipment || !type_equipment_id || !model_id) {
      return NextResponse.json(
        { success: false, message: 'Faltan campos requeridos' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: `UPDATE equipment SET
        code_sap_equipment = ?, fabric_code = ?,
        type_equipment_id = ?, model_id = ?,
        operation_mode_id = ?, environment_id = ?, control_type_id = ?,
        capacity_kg = ?, speed_ms = ?, stops = ?, accesses = ?,
        floors = ?, basements = ?, status = ?
      WHERE id = ?`,
      args: [
        code_sap_equipment, fabric_code || null,
        type_equipment_id, model_id,
        operation_mode_id || null, environment_id || null, control_type_id || null,
        capacity_kg ?? null, speed_ms ?? null,
        stops ?? null, accesses ?? null,
        floors ?? null, basements ?? null,
        status || 'OPERATIVO', id
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Equipo actualizado exitosamente',
    })
  } catch (error) {
    console.error('Error updating equipment:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al actualizar equipo',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
