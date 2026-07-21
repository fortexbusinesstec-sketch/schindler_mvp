import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const { id } = await params
    const body = await request.json()
    const { resolutionAction, notes } = body // 'ACCEPT_MOBILE_EXECUTION' | 'DISMISS_CONFLICT'

    if (!resolutionAction || !['ACCEPT_MOBILE_EXECUTION', 'DISMISS_CONFLICT'].includes(resolutionAction)) {
      return NextResponse.json(
        { success: false, message: 'resolutionAction debe ser ACCEPT_MOBILE_EXECUTION o DISMISS_CONFLICT' },
        { status: 400 }
      )
    }

    const conflictRes = await db.execute({
      sql: `SELECT id, work_order_id FROM work_order_conflicts WHERE id = ?`,
      args: [id],
    })

    if (conflictRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Conflicto no encontrado' },
        { status: 404 }
      )
    }

    const workOrderId = String(conflictRes.rows[0].work_order_id)
    const now = new Date().toISOString()
    const newReviewStatus = resolutionAction === 'ACCEPT_MOBILE_EXECUTION' ? 'resolved' : 'dismissed'

    // Actualizar conflicto y orden
    await db.execute({
      sql: `UPDATE work_order_conflicts SET resolved_at = ? WHERE id = ?`,
      args: [now, id],
    })

    await db.execute({
      sql: `UPDATE work_orders SET review_status = ?, updated_at = ? WHERE id = ?`,
      args: [newReviewStatus, now, workOrderId],
    })

    // Registrar evento de auditoría
    const auditId = crypto.randomUUID()
    await db.execute({
      sql: `INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, occurred_at, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        auditId,
        access.user.id,
        `CONFLICT_RESOLVED_${resolutionAction}`,
        'work_order_conflicts',
        id,
        now,
        JSON.stringify({ workOrderId, resolutionAction, notes: notes ?? '' }),
      ],
    })

    return NextResponse.json({
      success: true,
      message: 'Conflicto resuelto correctamente',
      data: { conflictId: id, workOrderId, reviewStatus: newReviewStatus },
    })
  } catch (error) {
    console.error('Error resolving conflict:', error)
    return NextResponse.json(
      { success: false, message: 'Error al resolver conflicto' },
      { status: 500 }
    )
  }
}
