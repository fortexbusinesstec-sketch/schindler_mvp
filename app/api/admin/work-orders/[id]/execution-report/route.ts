import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'
import { getPresignedGetUrl } from '@/lib/r2'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const { id } = await params

    // 1. Obtener la OT
    const orderRes = await db.execute({
      sql: `SELECT w.*,
                   u.full_name as technician_name,
                   u.email as technician_email,
                   c.name as client_name,
                   cc.name as cost_center_name,
                   cc.address as cost_center_address,
                   te.description as equipment_description,
                   e.code_sap_equipment as equipment_serial,
                   e.capacity_kg,
                   e.speed_ms,
                   e.stops,
                   e.accesses,
                   e.floors,
                   e.basements,
                   e.fabric_code,
                   m.description as model_name,
                   om.description as operation_mode,
                   env.description as environment,
                   ct.description as control_type
            FROM work_orders w
            LEFT JOIN users u ON w.assigned_technician_id = u.id
            LEFT JOIN client c ON w.client_id = c.id
            LEFT JOIN cost_center cc ON w.cost_center_id = cc.id
            LEFT JOIN equipment e ON w.equipment_id = e.id
            LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
            LEFT JOIN model m ON e.model_id = m.id
            LEFT JOIN operation_mode om ON e.operation_mode_id = om.id
            LEFT JOIN environment env ON e.environment_id = env.id
            LEFT JOIN control_type ct ON e.control_type_id = ct.id
            WHERE w.id = ?`,
      args: [id],
    })

    if (orderRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Orden de trabajo no encontrada' },
        { status: 404 }
      )
    }

    const orderRow = orderRes.rows[0]

    // 2. Obtener tareas y sus respuestas
    const tasksRes = await db.execute({
      sql: `SELECT t.id as task_id,
                   t.title,
                   t.response_type,
                   t.required,
                   t.options_json,
                   t.requires_photo,
                   t.photo_category,
                   t.order_index,
                   t.status as task_status,
                   r.id as response_id,
                   r.device_id,
                   r.response_json,
                   r.notes,
                   r.completed_at
            FROM work_order_tasks t
            LEFT JOIN work_order_task_responses r ON r.work_order_task_id = t.id
            WHERE t.work_order_id = ?
            ORDER BY t.order_index ASC`,
      args: [id],
    })

    const tasks = tasksRes.rows.map((r) => {
      let parsedResponse = null
      if (r.response_json) {
        try {
          parsedResponse = typeof r.response_json === 'string' ? JSON.parse(r.response_json) : r.response_json
        } catch {
          parsedResponse = r.response_json
        }
      }
      return {
        id: r.task_id,
        title: r.title,
        responseType: r.response_type,
        required: r.required === 1 || r.required === '1',
        optionsJson: r.options_json,
        requiresPhoto: r.requires_photo === 1 || r.requires_photo === '1',
        photoCategory: r.photo_category,
        orderIndex: r.order_index,
        taskStatus: r.task_status,
        response: r.response_id
          ? {
              id: r.response_id,
              deviceId: r.device_id,
              value: parsedResponse,
              notes: r.notes,
              completedAt: r.completed_at,
            }
          : null,
      }
    })

    // 3. Obtener evidencias / fotos R2
    const attachmentsRes = await db.execute({
      sql: `SELECT id, work_order_task_id, r2_key, content_type, file_size, category, confirmed_at
            FROM mobile_uploads
            WHERE work_order_id = ?`,
      args: [id],
    })

    const attachments = await Promise.all(
      attachmentsRes.rows.map(async (row) => {
        const r2Key = String(row.r2_key ?? '')
        let url = null
        if (r2Key) {
          url = await getPresignedGetUrl(r2Key)
        }
        return {
          id: row.id,
          workOrderTaskId: row.work_order_task_id,
          r2Key,
          contentType: row.content_type,
          fileSize: row.file_size,
          category: row.category ?? 'EVIDENCIA',
          confirmedAt: row.confirmed_at,
          url,
        }
      })
    )

    // 4. Obtener firma digital
    const signatureRes = await db.execute({
      sql: `SELECT id, signer_name, signer_title as signer_role, r2_key as signature_r2_key, signed_at
            FROM work_order_signatures
            WHERE work_order_id = ?
            LIMIT 1`,
      args: [id],
    })

    let signature = null
    if (signatureRes.rows.length > 0) {
      const sigRow = signatureRes.rows[0]
      const sigKey = String(sigRow.signature_r2_key ?? '')
      let url = null
      if (sigKey) {
        url = await getPresignedGetUrl(sigKey)
      }
      signature = {
        id: sigRow.id,
        signerName: sigRow.signer_name,
        signerRole: sigRow.signer_role,
        signatureR2Key: sigKey,
        signedAt: sigRow.signed_at,
        url,
      }
    }

    // 5. Obtener company profile (firma por defecto)
    const companyRes = await db.execute('SELECT admin_name, admin_title, admin_signature_url, address, phone, website FROM company_profile LIMIT 1')
    let companyProfile: { adminName: string | null; adminTitle: string | null; adminSignatureUrl: string | null; address: string | null; phone: string | null; website: string | null } = {
      adminName: null,
      adminTitle: null,
      adminSignatureUrl: null,
      address: null,
      phone: null,
      website: null,
    }
    if (companyRes.rows.length > 0) {
      const cp = companyRes.rows[0]
      let sigUrl: string | null = null
      const key = String(cp.admin_signature_url || '')
      if (key) {
        sigUrl = key.startsWith('http') ? key : await getPresignedGetUrl(key)
      }
      companyProfile = {
        adminName: String(cp.admin_name || ''),
        adminTitle: String(cp.admin_title || ''),
        adminSignatureUrl: sigUrl,
        address: String(cp.address || ''),
        phone: String(cp.phone || ''),
        website: String(cp.website || ''),
      }
    }

    // 6. Obtener materiales / repuestos consumidos
    const materialsRes = await db.execute({
      sql: `SELECT m.*, c.name as component_name
            FROM work_order_materials m
            LEFT JOIN components c ON m.component_id = c.id
            WHERE m.work_order_id = ?`,
      args: [id],
    })

    const materials = materialsRes.rows.map((row) => ({
      id: row.id,
      componentId: row.component_id,
      componentName: row.component_name,
      sapPartCode: row.sap_part_code,
      actionType: row.action_type,
      description: row.description,
      quantity: Number(row.quantity ?? 1),
      unit: row.unit,
      observation: row.observation,
      createdAt: row.created_at,
    }))

    // Consolidar respuesta
    return NextResponse.json({
      success: true,
      data: {
        order: {
          id: orderRow.id,
          orderNumber: orderRow.sap_order_id ?? String(orderRow.id).slice(0, 8),
          type: orderRow.work_order_type,
          status: orderRow.status,
          reviewStatus: orderRow.review_status,
          componentId: orderRow.component_id,
          actionType: orderRow.action_type,
          startTime: orderRow.start_time,
          endTime: orderRow.end_time,
          location: {
            latitude: orderRow.latitude,
            longitude: orderRow.longitude,
            address: orderRow.address,
            notes: orderRow.location_notes,
            justification: orderRow.justification,
          },
          costCenterName: orderRow.cost_center_name,
          costCenterAddress: orderRow.cost_center_address,
          createdAt: orderRow.created_at,
          updatedAt: orderRow.updated_at,
        },
        technician: {
          id: orderRow.assigned_technician_id,
          name: orderRow.technician_name,
          email: orderRow.technician_email,
        },
        client: {
          name: orderRow.client_name,
        },
        equipment: {
          description: orderRow.equipment_description,
          serialNumber: orderRow.equipment_serial,
          capacityKg: orderRow.capacity_kg,
          speedMs: orderRow.speed_ms,
          stops: orderRow.stops,
          accesses: orderRow.accesses,
          floors: orderRow.floors,
          basements: orderRow.basements,
          fabricCode: orderRow.fabric_code,
          modelName: orderRow.model_name,
          operationMode: orderRow.operation_mode,
          environment: orderRow.environment,
          controlType: orderRow.control_type,
        },
        tasks,
        attachments,
        signature,
        companyProfile,
        materials,
      },
    })
  } catch (error) {
    console.error('Error fetching execution report:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener reporte de ejecución' },
      { status: 500 }
    )
  }
}
