import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const typesResult = await db.execute({
      sql: 'SELECT id, description FROM type_equipment ORDER BY description ASC',
      args: []
    })
    const modelsResult = await db.execute({
      sql: 'SELECT id, description FROM model ORDER BY description ASC',
      args: []
    })
    const operationModesResult = await db.execute({
      sql: 'SELECT id, description FROM operation_mode ORDER BY description ASC',
      args: []
    })
    const environmentsResult = await db.execute({
      sql: 'SELECT id, description FROM environment ORDER BY description ASC',
      args: []
    })
    const controlTypesResult = await db.execute({
      sql: 'SELECT id, description FROM control_type ORDER BY description ASC',
      args: []
    })

    return NextResponse.json({
      success: true,
      data: {
        types: typesResult.rows,
        models: modelsResult.rows,
        operation_modes: operationModesResult.rows,
        environments: environmentsResult.rows,
        control_types: controlTypesResult.rows,
      }
    })
  } catch (error) {
    console.error('Error fetching equipment data:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener datos de equipos' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const {
      cost_center_id,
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

    if (!cost_center_id || !code_sap_equipment || !type_equipment_id || !model_id) {
      return NextResponse.json(
        { success: false, message: 'Faltan campos requeridos' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()

    await db.execute({
      sql: `INSERT INTO equipment (
        id, cost_center_id, code_sap_equipment, fabric_code,
        type_equipment_id, model_id, operation_mode_id, environment_id,
        control_type_id, capacity_kg, speed_ms, stops, accesses,
        floors, basements, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, cost_center_id, code_sap_equipment, fabric_code || null,
        type_equipment_id, model_id,
        operation_mode_id || null, environment_id || null,
        control_type_id || null,
        capacity_kg || null, speed_ms || null,
        stops || null, accesses || null,
        floors || null, basements || null,
        status || 'OPERATIVO',
      ]
    })

    return NextResponse.json({
      success: true,
      message: 'Equipo creado exitosamente',
      data: { id }
    })
  } catch (error) {
    console.error('Error creating equipment:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al crear equipo',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
