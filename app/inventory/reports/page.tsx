import { db } from "@/lib/db"
import AdminLayout from "@/components/admin-layout"
import ReportsList from "@/components/reports-list"

export const dynamic = 'force-dynamic'

export default async function ReportsPage() {
  const result = await db.execute({
    sql: `SELECT 
        wo.id,
        wo.work_order_type,
        wo.client_id,
        wo.cost_center_id,
        wo.equipment_id,
        wo.emergency_type,
        wo.emergency_justification,
        wo.corrective_justification,
        wo.sap_order_id,
        wo.assigned_technician_id,
        wo.status,
        wo.issued_by_notes,
        wo.visit_date_time,
        wo.completed_at,
        wo.technician_observations,
        c.name as client_name,
        cc.name as cost_center_name,
        e.code_sap_equipment as equipment_code,
        te.description as equipment_type,
        u.full_name as technician_name,
        u.sap_employee_id as technician_sap_id
      FROM work_orders wo
      LEFT JOIN client c ON wo.client_id = c.id
      LEFT JOIN cost_center cc ON wo.cost_center_id = cc.id
      LEFT JOIN equipment e ON wo.equipment_id = e.id
      LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
      LEFT JOIN users u ON wo.assigned_technician_id = u.id
      WHERE wo.status = 'completed'
      ORDER BY wo.completed_at DESC NULLS LAST`,
    args: []
  })

  const workOrders = result.rows.map((row: any) => ({
    id: row.id,
    work_order_type: row.work_order_type,
    client_name: row.client_name || '',
    cost_center_name: row.cost_center_name || '',
    equipment_code: row.equipment_code || '',
    equipment_type: row.equipment_type || '',
    technician_name: row.technician_name || '',
    technician_sap_id: row.technician_sap_id || '',
    visit_date_time: row.visit_date_time || '',
    completed_at: row.completed_at || '',
    created_at: '',
    emergency_type: row.emergency_type || '',
    corrective_justification: row.corrective_justification || '',
    sap_order_id: row.sap_order_id || '',
  }))

  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <ReportsList workOrders={workOrders} />
        </div>
      </div>
    </AdminLayout>
  )
}
