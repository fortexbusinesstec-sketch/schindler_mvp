import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import db from '@/lib/db';
import { OrderDetailClient } from './client';

interface Order {
  id: string;
  work_order_type: string;
  creation_source: string;
  client_id: string;
  cost_center_id: string;
  equipment_id: string;
  emergency_type: string | null;
  emergency_justification: string | null;
  corrective_justification: string | null;
  derived_from_work_order_id: string | null;
  sap_order_id: string | null;
  assigned_technician_id: string;
  created_by_user_id: string | null;
  status: string;
  issued_by_notes: string | null;
  signed_at: string | null;
  signature_url: string | null;
  device_info: string | null;
  geolocation: string | null;
  started_at: string | null;
  completed_at: string | null;
  visit_date_time: string | null;
  technician_observations: string | null;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  technician_name: string;
}

interface Attachment {
  id: string;
  work_order_id: string;
  file_url: string;
  file_type: string;
  category: string;
  description: string | null;
  uploaded_at: string;
}

async function getOrderDetails(orderId: string, technicianId: string): Promise<Order | null> {
  const result = await db.execute({
    sql: `
      SELECT 
        wo.id,
        wo.work_order_type,
        wo.creation_source,
        wo.client_id,
        wo.cost_center_id,
        wo.equipment_id,
        wo.emergency_type,
        wo.emergency_justification,
        wo.corrective_justification,
        wo.derived_from_work_order_id,
        wo.sap_order_id,
        wo.assigned_technician_id,
        wo.created_by_user_id,
        wo.status,
        wo.issued_by_notes,
        wo.signed_at,
        wo.signature_url,
        wo.device_info,
        wo.geolocation,
        wo.started_at,
        wo.completed_at,
        wo.visit_date_time,
        wo.technician_observations,
        c.name as client_name,
        cc.name as cost_center_name,
        e.code_sap_equipment as equipment_code,
        te.description as equipment_type,
        u.full_name as technician_name
      FROM work_orders wo
      LEFT JOIN client c ON wo.client_id = c.id
      LEFT JOIN cost_center cc ON wo.cost_center_id = cc.id
      LEFT JOIN equipment e ON wo.equipment_id = e.id
      LEFT JOIN type_equipment te ON e.type_equipment_id = te.id
      LEFT JOIN users u ON wo.assigned_technician_id = u.id
      WHERE wo.id = ? AND wo.assigned_technician_id = ?
    `,
    args: [orderId, technicianId]
  });

  if (result.rows.length === 0) return null;
  
  const row = result.rows[0];
  return {
    id: row.id as string,
    work_order_type: row.work_order_type as string,
    creation_source: row.creation_source as string,
    client_id: row.client_id as string,
    cost_center_id: row.cost_center_id as string,
    equipment_id: row.equipment_id as string,
    emergency_type: row.emergency_type as string | null,
    emergency_justification: row.emergency_justification as string | null,
    corrective_justification: row.corrective_justification as string | null,
    derived_from_work_order_id: row.derived_from_work_order_id as string | null,
    sap_order_id: row.sap_order_id as string | null,
    assigned_technician_id: row.assigned_technician_id as string,
    created_by_user_id: row.created_by_user_id as string | null,
    status: row.status as string,
    issued_by_notes: row.issued_by_notes as string | null,
    signed_at: row.signed_at as string | null,
    signature_url: row.signature_url as string | null,
    device_info: row.device_info as string | null,
    geolocation: row.geolocation as string | null,
    started_at: row.started_at as string | null,
    completed_at: row.completed_at as string | null,
    visit_date_time: row.visit_date_time as string | null,
    technician_observations: row.technician_observations as string | null,
    client_name: row.client_name as string,
    cost_center_name: row.cost_center_name as string,
    equipment_code: row.equipment_code as string,
    equipment_type: row.equipment_type as string,
    technician_name: row.technician_name as string,
  };
}

async function getAttachments(orderId: string): Promise<Attachment[]> {
  const result = await db.execute({
    sql: `
      SELECT id, work_order_id, file_url, file_type, category, description, uploaded_at
      FROM work_order_attachments 
      WHERE work_order_id = ?
      ORDER BY uploaded_at DESC
    `,
    args: [orderId]
  });

  return result.rows.map(row => ({
    id: row.id as string,
    work_order_id: row.work_order_id as string,
    file_url: row.file_url as string,
    file_type: row.file_type as string,
    category: row.category as string,
    description: row.description as string | null,
    uploaded_at: row.uploaded_at as string,
  }));
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const cookieStore = await cookies();
  const userId = cookieStore.get('user_id')?.value;
  const userRole = cookieStore.get('user_role')?.value;
  const userName = cookieStore.get('user_name')?.value;

  if (!userId || userRole !== 'TECHNICIAN') {
    redirect('/login');
  }

  const { id } = await params;
  const order = await getOrderDetails(id, userId);
  const attachments = await getAttachments(id);

  if (!order) {
    notFound();
  }

  return <OrderDetailClient order={order} attachments={attachments} technicianName={userName || 'Técnico'} />;
}
