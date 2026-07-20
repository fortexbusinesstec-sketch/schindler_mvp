import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET() {
  try {
    const result = await db.execute({
      sql: `
        SELECT 
          id,
          full_name,
          email,
          sap_employee_id
        FROM users 
        WHERE role = 'TECHNICIAN' AND is_active = 1
        ORDER BY full_name ASC
      `,
      args: []
    });
    
    return NextResponse.json({ technicians: result.rows });
  } catch (error) {
    console.error('Error fetching technicians:', error);
    return NextResponse.json(
      { error: 'Failed to fetch technicians' },
      { status: 500 }
    );
  }
}