import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const clientId = searchParams.get('client_id')
    const costCenterId = searchParams.get('cost_center_id')

    let whereClauses: string[] = []
    let args: any[] = []

    if (costCenterId) {
      whereClauses.push('e.cost_center_id = ?')
      args.push(costCenterId)
    } else if (clientId) {
      whereClauses.push('cc.client_id = ?')
      args.push(clientId)
    }

    const whereSQL = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : ''

    const result = await db.execute({
      sql: `
        SELECT
          e.id, e.code_sap_equipment, e.fabric_code, e.cost_center_id,
          e.type_equipment_id, e.model_id, e.operation_mode_id,
          e.environment_id, e.control_type_id, e.capacity_kg, e.speed_ms,
          e.stops, e.accesses, e.floors, e.basements, e.status,
          te.description as type_description,
          m.description as model_description,
          cc.name as cost_center_name,
          cl.id as client_id,
          cl.name as client_name
        FROM equipment e
        LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
        LEFT JOIN model m ON e.model_id = m.id
        LEFT JOIN cost_center cc ON e.cost_center_id = cc.id
        LEFT JOIN client cl ON cc.client_id = cl.id
        ${whereSQL}
        ORDER BY cl.name, cc.name, e.code_sap_equipment
      `,
      args
    })

    const equipmentList = await Promise.all(
      result.rows.map(async (row: any) => {
        const compResult = await db.execute({
          sql: `SELECT 
            ec.id, ec.equipment_id, ec.component_id, ec.installation_date,
            ec.current_status, ec.remaining_life_months, ec.last_inspection_date,
            c.name as component_name, c.model as component_model,
            c.sap_part_code, c.description as component_description
          FROM equipment_components ec
          LEFT JOIN components c ON ec.component_id = c.id
          WHERE ec.equipment_id = ?
          ORDER BY c.name ASC`,
          args: [row.id]
        })

        return {
          id: row.id,
          code_sap_equipment: row.code_sap_equipment,
          fabric_code: row.fabric_code || '',
          cost_center_id: row.cost_center_id,
          type_equipment_id: row.type_equipment_id || '',
          model_id: row.model_id || '',
          operation_mode_id: row.operation_mode_id || '',
          environment_id: row.environment_id || '',
          control_type_id: row.control_type_id || '',
          capacity_kg: row.capacity_kg,
          speed_ms: row.speed_ms,
          stops: row.stops,
          accesses: row.accesses,
          floors: row.floors,
          basements: row.basements,
          status: row.status || 'OPERATIVO',
          type_description: row.type_description || '',
          model_description: row.model_description || '',
          cost_center_name: row.cost_center_name || '',
          client_id: row.client_id || '',
          client_name: row.client_name || '',
          components: compResult.rows.map((c: any) => ({
            id: c.id,
            equipment_id: c.equipment_id,
            component_id: c.component_id,
            installation_date: c.installation_date || '',
            current_status: c.current_status || 'OK',
            remaining_life_months: c.remaining_life_months,
            last_inspection_date: c.last_inspection_date || '',
            component_name: c.component_name || '',
            component_model: c.component_model || '',
            sap_part_code: c.sap_part_code || '',
            component_description: c.component_description || '',
          })),
        }
      })
    )

    const clientsResult = await db.execute({
      sql: 'SELECT id, name FROM client ORDER BY name ASC',
      args: []
    })

    return NextResponse.json({
      success: true,
      data: {
        equipment: equipmentList,
        clients: clientsResult.rows,
      }
    })
  } catch (error) {
    console.error('Error fetching equipment list:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener equipos' },
      { status: 500 }
    )
  }
}
