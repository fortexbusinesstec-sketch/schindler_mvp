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
    const { name, billing_address, billing_email } = await request.json()

    if (!name || !billing_address) {
      return NextResponse.json(
        { success: false, message: 'Nombre y dirección son requeridos' },
        { status: 400 }
      )
    }

    await db.execute({
      sql: 'UPDATE client SET name = ?, billing_address = ?, billing_email = ? WHERE id = ?',
      args: [name, billing_address, billing_email || null, id]
    })

    return NextResponse.json({
      success: true,
      message: 'Cliente actualizado exitosamente',
    })
  } catch (error) {
    console.error('Error updating client:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al actualizar cliente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { id } = await params

    const clientResult = await db.execute({
      sql: 'SELECT id, name, billing_address, billing_email, status FROM client WHERE id = ?',
      args: [id]
    })

    if (clientResult.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Cliente no encontrado' },
        { status: 404 }
      )
    }

    const client = clientResult.rows[0] as any

    const costCentersResult = await db.execute({
      sql: 'SELECT id, name, address, district, contact_phone FROM cost_center WHERE client_id = ? ORDER BY name ASC',
      args: [id]
    })

    const costCenters = await Promise.all(
      costCentersResult.rows.map(async (cc: any) => {
        const equipmentResult = await db.execute({
          sql: `
            SELECT 
              e.id,
              e.code_sap_equipment,
              e.fabric_code,
              e.type_equipment_id,
              e.model_id,
              e.operation_mode_id,
              e.environment_id,
              e.control_type_id,
              e.capacity_kg,
              e.speed_ms,
              e.stops,
              e.accesses,
              e.floors,
              e.basements,
              e.status,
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
            WHERE e.cost_center_id = ?
            ORDER BY e.code_sap_equipment ASC
          `,
          args: [cc.id]
        })

        return {
          id: cc.id,
          name: cc.name,
          address: cc.address,
          district: cc.district || '',
          contact_phone: cc.contact_phone || '',
          equipment: equipmentResult.rows.map((eq: any) => ({
            id: eq.id,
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
            status: eq.status,
            type_description: eq.type_description || '',
            model_description: eq.model_description || '',
            operation_mode_description: eq.operation_mode_description || '',
            environment_description: eq.environment_description || '',
            control_type_description: eq.control_type_description || '',
          })),
        }
      })
    )

    return NextResponse.json({
      success: true,
      data: {
        id: client.id,
        name: client.name,
        billing_address: client.billing_address || '',
        billing_email: client.billing_email || '',
        status: client.status,
        cost_centers: costCenters,
      }
    })
  } catch (error) {
    console.error('Error fetching client:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al obtener cliente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
