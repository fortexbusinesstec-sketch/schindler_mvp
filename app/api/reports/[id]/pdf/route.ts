import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import React from 'react'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'
import { ReportPdfDocument, type ReportPdfData } from '@/components/reports/pdf/report-pdf-document'
import { getPresignedGetUrl } from '@/lib/r2'

async function buildPdfResponse(id: string, overrides: Partial<ReportPdfData> = {}) {
  // 1. Obtener la OT o el Reporte por ID
  const orderRes = await db.execute({
    sql: `SELECT w.*,
                 c.name as client_name,
                 c.billing_address as client_address,
                 cc.name as cost_center_name,
                 te.description as equipment_description,
                 e.code_sap_equipment as equipment_code,
                 e.capacity_kg,
                 e.speed_ms,
                 e.stops,
                 te.description as equipment_type,
                 m.description as equipment_model,
                 u.full_name as technician_name
          FROM work_orders w
          LEFT JOIN client c ON w.client_id = c.id
          LEFT JOIN cost_center cc ON w.cost_center_id = cc.id
          LEFT JOIN equipment e ON w.equipment_id = e.id
          LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
          LEFT JOIN model m ON e.model_id = m.id
          LEFT JOIN users u ON w.assigned_technician_id = u.id
          WHERE w.id = ? OR w.sap_order_id = ?`,
    args: [id, id],
  })

  if (orderRes.rows.length === 0) {
    return NextResponse.json(
      { success: false, message: 'Orden de trabajo no encontrada' },
      { status: 404 }
    )
  }

  const order = orderRes.rows[0]
  const workOrderId = String(order.id)

  // 2. Obtener fotos / adjuntos de R2
  const attachmentsRes = await db.execute({
    sql: `SELECT id, r2_key, category
          FROM mobile_uploads
          WHERE work_order_id = ?
          LIMIT 4`,
    args: [workOrderId],
  })

  const photos = await Promise.all(
    attachmentsRes.rows.map(async (r) => {
      const r2Key = String(r.r2_key || '')
      const url = r2Key ? await getPresignedGetUrl(r2Key) : ''
      return {
        id: String(r.id),
        url,
        category: String(r.category || 'Evidencia de Terreno'),
      }
    })
  )

  // 3. Obtener observaciones refinadas o crudas
  const responseNotesRes = await db.execute({
    sql: `SELECT notes FROM work_order_task_responses WHERE work_order_id = ? AND notes IS NOT NULL LIMIT 3`,
    args: [workOrderId],
  })

  const rawNotesList = responseNotesRes.rows.map((r) => String(r.notes)).filter(Boolean)
  const combinedNotes = rawNotesList.join('; ') || 'Inspección técnica de mantenimiento realizada en conformidad.'

  // 4. Obtener datos de Firma de Company Profile o Terrain Signatures
  let signatureUrl: string | undefined = undefined
  const companyRes = await db.execute('SELECT admin_name, admin_title, admin_signature_url FROM company_profile LIMIT 1')
  if (companyRes.rows.length > 0) {
    const cp = companyRes.rows[0]
    const key = String(cp.admin_signature_url || '')
    if (key) {
      signatureUrl = key.startsWith('http') ? key : await getPresignedGetUrl(key)
    }
  }

  if (!signatureUrl) {
    const sigRes = await db.execute({
      sql: 'SELECT r2_key FROM work_order_signatures WHERE work_order_id = ? LIMIT 1',
      args: [workOrderId],
    })
    if (sigRes.rows.length > 0) {
      const key = String(sigRes.rows[0].r2_key || '')
      if (key) {
        signatureUrl = key.startsWith('http') ? key : await getPresignedGetUrl(key)
      }
    }
  }

  // 5. Preparar datos estructurados para el PDF combinando valores por defecto y overrides
  const pdfData: ReportPdfData = {
    reportType: overrides.reportType || (order.work_order_type === 'EMERGENCY' ? 'EMERGENCY' : 'CORRECTIVE'),
    orderNumber: overrides.orderNumber || String(order.sap_order_id || String(order.id).slice(0, 8)),
    visitDate: overrides.visitDate || String(order.created_at || ''),
    completedDate: overrides.completedDate || String(order.completed_at || new Date().toISOString()),
    senderName: overrides.senderName || 'Ing. Carlos Rodríguez - Supervisor de Ascensores',
    senderTitle: overrides.senderTitle || 'Supervisor de Servicios Schindler',
    recipientName: overrides.recipientName || String(order.client_name || 'Cliente Schindler'),
    clientName: overrides.clientName || String(order.client_name || 'Cliente Registrado'),
    clientAddress: overrides.clientAddress || String(order.cost_center_name || order.client_address || 'Sede Principal'),
    contractType: overrides.contractType || 'Estándar',
    equipmentType: overrides.equipmentType || String(order.equipment_type || 'Ascensor'),
    equipmentCode: overrides.equipmentCode || String(order.equipment_code || String(order.id).slice(0, 8)),
    equipmentModel: overrides.equipmentModel || String(order.equipment_model || 'Schindler'),
    capacityKg: overrides.capacityKg !== undefined ? overrides.capacityKg : (order.capacity_kg ? Number(order.capacity_kg) : 'N/A'),
    speedMs: overrides.speedMs !== undefined ? overrides.speedMs : (order.speed_ms ? Number(order.speed_ms) : 'N/A'),
    stops: overrides.stops !== undefined ? overrides.stops : (order.stops ? Number(order.stops) : 'N/A'),
    serviceSummaryText: overrides.serviceSummaryText ||
      (order.work_order_type === 'EMERGENCY'
        ? 'Hemos realizado la atención prioritaria de emergencia debido a que este componente sirve para asegurar el funcionamiento del equipo y la movilidad segura de los clientes.'
        : 'Hemos realizado un mantenimiento correctivo de tipo suministro debido a que este componente sirve para desplegar los escalones/tracción, asegurando el funcionamiento continuo.'),
    observationsText: overrides.observationsText || combinedNotes,
    executiveName: overrides.executiveName || 'Ing. Melvin Meza',
    executiveTitle: overrides.executiveTitle || 'Ejecutivo Cuentas Clave / Supervisor',
    executiveSignatureUrl: overrides.executiveSignatureUrl || signatureUrl,
    photos: overrides.photos || photos.filter((p) => Boolean(p.url)),
  }

  // 6. Renderizar el PDF a Buffer
  const pdfBuffer = await renderToBuffer(
    React.createElement(ReportPdfDocument, { data: pdfData }) as any
  )

  return new Response(pdfBuffer as any, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="Informe_Schindler_OT_${pdfData.orderNumber}.pdf"`,
    },
  })
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  const { id } = await params
  return buildPdfResponse(id)
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  const { id } = await params
  const body = await request.json()
  return buildPdfResponse(id, body)
}
