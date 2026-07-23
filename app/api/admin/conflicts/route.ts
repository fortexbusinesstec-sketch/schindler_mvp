import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') ?? 'pending' // 'pending' | 'resolved' | 'dismissed' | 'all'

    let query = `
      SELECT c.id as conflict_id,
             c.work_order_id,
             c.mutation_id,
             c.client_revision,
             c.server_revision,
             c.conflict_json,
             c.resolved_at,
             c.created_at as conflict_created_at,
             COALESCE(w.sap_order_id, SUBSTR(w.id, 1, 8)) as order_number,
             w.status as order_status,
             w.review_status,
             w.action_type,
             w.assigned_technician_id,
             u.full_name as technician_name,
             u.email as technician_email,
             cl.name as client_name
      FROM work_order_conflicts c
      JOIN work_orders w ON c.work_order_id = w.id
      LEFT JOIN users u ON w.assigned_technician_id = u.id
      LEFT JOIN client cl ON w.client_id = cl.id
      WHERE 1=1
    `
    const args: unknown[] = []

    if (status !== 'all') {
      if (status === 'pending') {
        query += ` AND c.resolved_at IS NULL AND w.review_status = 'pending'`
      } else if (status === 'resolved') {
        query += ` AND (c.resolved_at IS NOT NULL OR w.review_status = 'resolved')`
      } else if (status === 'dismissed') {
        query += ` AND w.review_status = 'dismissed'`
      }
    }

    query += ` ORDER BY c.created_at DESC`

    const result = await db.execute({ sql: query, args: args as import('@libsql/client').InArgs })

    const conflicts = result.rows.map((row) => {
      let parsedConflict = {}
      try {
        parsedConflict = typeof row.conflict_json === 'string' ? JSON.parse(row.conflict_json) : row.conflict_json
      } catch {
        parsedConflict = { raw: row.conflict_json }
      }

      return {
        id: row.conflict_id,
        workOrderId: row.work_order_id,
        orderNumber: row.order_number,
        orderStatus: row.order_status,
        reviewStatus: row.review_status,
        actionType: row.action_type,
        mutationId: row.mutation_id,
        clientRevision: row.client_revision,
        serverRevision: row.server_revision,
        conflictData: parsedConflict,
        resolvedAt: row.resolved_at,
        createdAt: row.conflict_created_at,
        technician: {
          id: row.assigned_technician_id,
          name: row.technician_name,
          email: row.technician_email,
        },
        clientName: row.client_name,
      }
    })

    return NextResponse.json({ success: true, data: conflicts })
  } catch (error) {
    console.error('Error fetching conflicts:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener lista de conflictos' },
      { status: 500 }
    )
  }
}
