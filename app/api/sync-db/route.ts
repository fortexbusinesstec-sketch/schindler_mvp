import { NextResponse } from 'next/server'
import type { Client } from '@libsql/client'
import { maintenanceRouteUnavailable } from '@/lib/auth/maintenance'

const migrations: { table: string; column: string; definition: string }[] = [
  // client
  { table: 'client', column: 'name', definition: 'TEXT' },
  { table: 'client', column: 'billing_address', definition: 'TEXT' },
  { table: 'client', column: 'billing_email', definition: 'TEXT' },
  { table: 'client', column: 'status', definition: 'TEXT DEFAULT \'ACTIVO\'' },

  // cost_center
  { table: 'cost_center', column: 'client_id', definition: 'TEXT NOT NULL' },
  { table: 'cost_center', column: 'name', definition: 'TEXT NOT NULL' },
  { table: 'cost_center', column: 'address', definition: 'TEXT NOT NULL' },
  { table: 'cost_center', column: 'district', definition: 'TEXT' },
  { table: 'cost_center', column: 'latitude', definition: 'REAL' },
  { table: 'cost_center', column: 'longitude', definition: 'REAL' },
  { table: 'cost_center', column: 'contact_phone', definition: 'TEXT' },

  // type_equipment
  { table: 'type_equipment', column: 'description', definition: 'TEXT NOT NULL' },

  // model
  { table: 'model', column: 'description', definition: 'TEXT NOT NULL' },

  // operation_mode
  { table: 'operation_mode', column: 'description', definition: 'TEXT NOT NULL' },

  // environment
  { table: 'environment', column: 'description', definition: 'TEXT NOT NULL' },

  // control_type
  { table: 'control_type', column: 'description', definition: 'TEXT NOT NULL' },

  // maintenance_plans
  { table: 'maintenance_plans', column: 'name', definition: 'TEXT NOT NULL' },
  { table: 'maintenance_plans', column: 'description', definition: 'TEXT' },
  { table: 'maintenance_plans', column: 'frequency', definition: 'TEXT' },
  { table: 'maintenance_plans', column: 'is_active', definition: 'INTEGER DEFAULT 1' },

  // equipment
  { table: 'equipment', column: 'cost_center_id', definition: 'TEXT NOT NULL' },
  { table: 'equipment', column: 'code_sap_equipment', definition: 'TEXT NOT NULL' },
  { table: 'equipment', column: 'fabric_code', definition: 'TEXT' },
  { table: 'equipment', column: 'type_equipment_id', definition: 'TEXT NOT NULL' },
  { table: 'equipment', column: 'model_id', definition: 'TEXT NOT NULL' },
  { table: 'equipment', column: 'status', definition: 'TEXT' },
  { table: 'equipment', column: 'id_plan', definition: 'TEXT' },
  { table: 'equipment', column: 'reference_photos', definition: 'TEXT DEFAULT \'[]\'' },
  { table: 'equipment', column: 'operation_mode_id', definition: 'TEXT' },
  { table: 'equipment', column: 'environment_id', definition: 'TEXT' },
  { table: 'equipment', column: 'control_type_id', definition: 'TEXT' },
  { table: 'equipment', column: 'capacity_kg', definition: 'INTEGER' },
  { table: 'equipment', column: 'speed_ms', definition: 'REAL' },
  { table: 'equipment', column: 'stops', definition: 'INTEGER' },
  { table: 'equipment', column: 'accesses', definition: 'INTEGER' },
  { table: 'equipment', column: 'floors', definition: 'INTEGER' },
  { table: 'equipment', column: 'basements', definition: 'INTEGER' },

  // users
  { table: 'users', column: 'full_name', definition: 'TEXT NOT NULL' },
  { table: 'users', column: 'email', definition: 'TEXT UNIQUE' },
  { table: 'users', column: 'phone', definition: 'TEXT' },
  { table: 'users', column: 'role', definition: 'TEXT NOT NULL' },
  { table: 'users', column: 'sap_employee_id', definition: 'TEXT' },
  { table: 'users', column: 'password', definition: 'TEXT' },
  { table: 'users', column: 'is_active', definition: 'INTEGER DEFAULT 1' },

  // components
  { table: 'components', column: 'name', definition: 'TEXT NOT NULL' },
  { table: 'components', column: 'model', definition: 'TEXT NOT NULL' },
  { table: 'components', column: 'sap_part_code', definition: 'TEXT' },
  { table: 'components', column: 'description', definition: 'TEXT' },
  { table: 'components', column: 'functionality', definition: 'TEXT' },
  { table: 'components', column: 'maintenance_criteria', definition: 'TEXT' },
  { table: 'components', column: 'risks', definition: 'TEXT' },
  { table: 'components', column: 'is_critical', definition: 'INTEGER DEFAULT 0' },
  { table: 'components', column: 'estimated_cost', definition: 'REAL' },
  { table: 'components', column: 'brand', definition: 'TEXT' },
  { table: 'components', column: 'is_active', definition: 'INTEGER DEFAULT 1' },

  // work_orders
  { table: 'work_orders', column: 'work_order_type', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'creation_source', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'client_id', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'cost_center_id', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'equipment_id', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'emergency_type', definition: 'TEXT' },
  { table: 'work_orders', column: 'emergency_justification', definition: 'TEXT' },
  { table: 'work_orders', column: 'corrective_justification', definition: 'TEXT' },
  { table: 'work_orders', column: 'derived_from_work_order_id', definition: 'TEXT' },
  { table: 'work_orders', column: 'sap_order_id', definition: 'TEXT' },
  { table: 'work_orders', column: 'assigned_technician_id', definition: 'TEXT NOT NULL' },
  { table: 'work_orders', column: 'created_by_user_id', definition: 'TEXT' },
  { table: 'work_orders', column: 'status', definition: 'TEXT NOT NULL DEFAULT \'pending\'' },
  { table: 'work_orders', column: 'issued_by_notes', definition: 'TEXT' },
  { table: 'work_orders', column: 'signed_at', definition: 'TEXT' },
  { table: 'work_orders', column: 'signature_url', definition: 'TEXT' },
  { table: 'work_orders', column: 'device_info', definition: 'TEXT DEFAULT \'{}\'' },
  { table: 'work_orders', column: 'geolocation', definition: 'TEXT DEFAULT \'{}\'' },
  { table: 'work_orders', column: 'started_at', definition: 'TEXT' },
  { table: 'work_orders', column: 'completed_at', definition: 'TEXT' },
  { table: 'work_orders', column: 'visit_date_time', definition: 'TEXT' },
  { table: 'work_orders', column: 'technician_observations', definition: 'TEXT' },
  { table: 'work_orders', column: 'created_at', definition: 'TEXT NOT NULL DEFAULT (datetime(\'now\'))' },

  // equipment_components
  { table: 'equipment_components', column: 'equipment_id', definition: 'TEXT NOT NULL' },
  { table: 'equipment_components', column: 'component_id', definition: 'TEXT NOT NULL' },
  { table: 'equipment_components', column: 'installation_date', definition: 'TEXT' },
  { table: 'equipment_components', column: 'current_status', definition: 'TEXT DEFAULT \'OK\'' },
  { table: 'equipment_components', column: 'remaining_life_months', definition: 'INTEGER' },
  { table: 'equipment_components', column: 'last_inspection_date', definition: 'TEXT' },

  // component_tasks
  { table: 'component_tasks', column: 'component_id', definition: 'TEXT NOT NULL' },
  { table: 'component_tasks', column: 'task_description', definition: 'TEXT NOT NULL' },
  { table: 'component_tasks', column: 'category', definition: 'TEXT' },
  { table: 'component_tasks', column: 'is_critical', definition: 'INTEGER DEFAULT 0' },
  { table: 'component_tasks', column: 'requires_photo', definition: 'INTEGER DEFAULT 0' },
  { table: 'component_tasks', column: 'order_index', definition: 'INTEGER' },

  // company_profile
  { table: 'company_profile', column: 'company_name', definition: 'TEXT NOT NULL' },
  { table: 'company_profile', column: 'legal_name', definition: 'TEXT' },
  { table: 'company_profile', column: 'ruc', definition: 'TEXT' },
  { table: 'company_profile', column: 'logo_url', definition: 'TEXT' },
  { table: 'company_profile', column: 'address', definition: 'TEXT' },
  { table: 'company_profile', column: 'phone', definition: 'TEXT' },
  { table: 'company_profile', column: 'fax', definition: 'TEXT' },
  { table: 'company_profile', column: 'email', definition: 'TEXT' },
  { table: 'company_profile', column: 'website', definition: 'TEXT' },
  { table: 'company_profile', column: 'admin_name', definition: 'TEXT' },
  { table: 'company_profile', column: 'admin_title', definition: 'TEXT' },
  { table: 'company_profile', column: 'admin_signature_url', definition: 'TEXT' },
  { table: 'company_profile', column: 'report_header', definition: 'TEXT' },
  { table: 'company_profile', column: 'report_footer', definition: 'TEXT' },
  { table: 'company_profile', column: 'disclaimer_text', definition: 'TEXT' },

  // work_order_attachments (directo a OT)
  { table: 'work_order_attachments', column: 'work_order_id', definition: 'TEXT NOT NULL' },
  { table: 'work_order_attachments', column: 'file_url', definition: 'TEXT NOT NULL' },
  { table: 'work_order_attachments', column: 'file_type', definition: 'TEXT DEFAULT \'IMAGE\'' },
  { table: 'work_order_attachments', column: 'category', definition: 'TEXT DEFAULT \'GENERAL\'' },
  { table: 'work_order_attachments', column: 'description', definition: 'TEXT' },
  { table: 'work_order_attachments', column: 'uploaded_at', definition: 'TEXT DEFAULT (datetime(\'now\'))' },

  // reports
  { table: 'reports', column: 'work_order_id', definition: 'TEXT NOT NULL' },
  { table: 'reports', column: 'title', definition: 'TEXT NOT NULL' },
  { table: 'reports', column: 'notes', definition: 'TEXT' },
  { table: 'reports', column: 'created_at', definition: 'TEXT NOT NULL DEFAULT (datetime(\'now\'))' },
]

const tables = [
  'client',
  'cost_center',
  'type_equipment',
  'model',
  'operation_mode',
  'environment',
  'control_type',
  'maintenance_plans',
  'equipment',
  'users',
  'components',
  'work_orders',
  'work_order_attachments',
  'component_tasks',
  'equipment_components',
  'company_profile',
  'reports',
]

async function columnExists(client: Client, table: string, column: string): Promise<boolean> {
  try {
    const result = await client.execute({
      sql: `SELECT COUNT(*) as count FROM pragma_table_info('${table}') WHERE name = ?`,
      args: [column],
    })
    const row = result.rows[0] as { count?: unknown } | undefined
    return Number(row?.count) > 0
  } catch {
    return true
  }
}

export async function GET(request: Request) {
  const unavailable = maintenanceRouteUnavailable()
  if (unavailable) return unavailable
  const { requireAdminRequest } = await import('@/lib/auth/guards')
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  const { db } = await import('@/lib/db')
  const logs: string[] = []
  let hasError = false

  for (const table of tables) {
    try {
      await db.execute({ sql: `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY)`, args: [] })
      logs.push(`✓ Tabla '${table}' verificada/creada`)
    } catch (error) {
      logs.push(`✗ Error al crear tabla '${table}': ${error instanceof Error ? error.message : 'Unknown'}`)
      hasError = true
    }
  }

  for (const migration of migrations) {
    try {
      const exists = await columnExists(db, migration.table, migration.column)
      if (exists) continue

      await db.execute({
        sql: `ALTER TABLE ${migration.table} ADD COLUMN ${migration.column} ${migration.definition}`,
        args: [],
      })
      logs.push(`  → Columna '${migration.table}.${migration.column}' agregada`)
    } catch {
      logs.push(`  → Columna '${migration.table}.${migration.column}' ya existe (omitida)`)
    }
  }

  return NextResponse.json({
    success: !hasError,
    message: hasError ? 'Sincronización completada con errores' : 'Base de datos sincronizada correctamente',
    logs,
  })
}
