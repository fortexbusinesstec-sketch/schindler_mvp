import { NextResponse } from 'next/server';
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance';

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable();
  if (unavailable) return unavailable;
  const { requireAdminRequest } = await import('@/lib/auth/guards');
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const [{ db }, { hashPassword }] = await Promise.all([
      import('@/lib/db'),
      import('@/lib/mobile/security/passwords'),
    ]);
    // Verificar y crear usuarios de prueba si no existen
    const users = [
      {
        id: '1',
        full_name: 'Administrador Principal',
        email: 'admin@schindler.com',
        phone: '+51 987 654 321',
        role: 'ADMIN',
        sap_employee_id: 'EMP-001',
        password: 'admin123',
        is_active: 1
      },
      {
        id: '2',
        full_name: 'Técnico Juan Pérez',
        email: 'tecnico@schindler.com',
        phone: '+51 987 654 322',
        role: 'TECHNICIAN',
        sap_employee_id: 'EMP-002',
        password: 'tecnico123',
        is_active: 1
      },
    ];

    let createdCount = 0;
    let updatedCount = 0;

    for (const user of users) {
      const passwordHash = await hashPassword(user.password);
      try {
        // Intentar insertar o actualizar
        await db.execute({
          sql: `
            INSERT INTO users (full_name, email, phone, role, sap_employee_id, password, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET
              password = excluded.password,
              is_active = excluded.is_active
          `,
          args: [
            user.full_name,
            user.email,
            user.phone,
            user.role,
            user.sap_employee_id,
            passwordHash,
            user.is_active
          ]
        });
        updatedCount++;
      } catch {
        // Si el ON CONFLICT falla, intentar con INSERT OR REPLACE
        try {
          await db.execute({
            sql: `INSERT OR REPLACE INTO users (id, full_name, email, phone, role, sap_employee_id, password, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              user.id,
              user.full_name,
              user.email,
              user.phone,
              user.role,
              user.sap_employee_id,
              passwordHash,
              user.is_active
            ]
          });
          createdCount++;
        } catch (innerError) {
          console.error('Error creating user:', user.email, innerError);
        }
      }
    }

    // Obtener todos los usuarios para verificar
    const allUsers = await db.execute({
      sql: 'SELECT id, full_name, email, role FROM users',
      args: []
    });

    return NextResponse.json({
      success: true,
      message: 'Usuarios creados/actualizados exitosamente',
      created: createdCount,
      updated: updatedCount,
      users: allUsers.rows,
      totalUsers: allUsers.rows.length
    });
  } catch (error) {
    console.error('Error creando usuarios:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Error creando usuarios',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
