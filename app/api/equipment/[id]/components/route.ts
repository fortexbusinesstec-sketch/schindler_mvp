import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const { id: equipmentId } = await params;
    
    const result = await db.execute({
      sql: `
        SELECT 
          ec.component_id,
          c.name,
          c.model,
          c.sap_part_code,
          c.description,
          c.risks,
          c.is_critical,
          c.brand,
          ec.current_status,
          ec.remaining_life_months
        FROM equipment_components ec
        JOIN components c ON ec.component_id = c.id
        WHERE ec.equipment_id = ? AND c.is_active = 1
        ORDER BY c.name ASC
      `,
      args: [equipmentId]
    });
    
    return NextResponse.json({ components: result.rows });
  } catch (error) {
    console.error('Error fetching equipment components:', error);
    return NextResponse.json(
      { error: 'Failed to fetch equipment components' },
      { status: 500 }
    );
  }
}
