import { redirect } from 'next/navigation';
import db from '@/lib/db';
import { readWebSession } from '@/lib/auth/web-session';
import { TechnicianOrdersClient } from './client';

interface Order {
  id: string;
  work_order_type: string;
  status: string;
  visit_date_time: string | null;
  emergency_type: string | null;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  component_name: string;
  action_type: string;
}

async function getTechnicianOrders(technicianId: string): Promise<Order[]> {
  const result = await db.execute({
    sql: `
      SELECT 
        wo.id,
        wo.work_order_type,
        wo.status,
        wo.visit_date_time,
        wo.emergency_type,
        wo.action_type,
        c.name as client_name,
        cc.name as cost_center_name,
        e.code_sap_equipment as equipment_code,
        te.description as equipment_type,
        comp.name as component_name
      FROM work_orders wo
      LEFT JOIN client c ON wo.client_id = c.id
      LEFT JOIN cost_center cc ON wo.cost_center_id = cc.id
      LEFT JOIN equipment e ON wo.equipment_id = e.id
      LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
      LEFT JOIN components comp ON wo.component_id = comp.id
      WHERE wo.assigned_technician_id = ?
      ORDER BY 
        CASE wo.status
          WHEN 'pending' THEN 1
          WHEN 'assigned' THEN 2
          WHEN 'in_progress' THEN 3
          WHEN 'completed' THEN 4
          ELSE 5
        END,
        wo.visit_date_time ASC
    `,
    args: [technicianId]
  });

  return result.rows.map(row => ({
    id: row.id as string,
    work_order_type: row.work_order_type as string,
    status: row.status as string,
    visit_date_time: row.visit_date_time as string | null,
    emergency_type: row.emergency_type as string | null,
    action_type: row.action_type as string,
    client_name: row.client_name as string,
    cost_center_name: row.cost_center_name as string,
    equipment_code: row.equipment_code as string,
    equipment_type: row.equipment_type as string,
    component_name: row.component_name as string,
  }));
}

export default async function TecnicoPage() {
  const session = await readWebSession();

  if (!session || session.role !== 'TECHNICIAN') {
    redirect('/login');
  }

  const orders = await getTechnicianOrders(session.id);

  return <TechnicianOrdersClient orders={orders} technicianName={session.fullName} />;
}
