import db from './db';
import { runMobileV1Migration } from './db/mobile-v1-schema';
import { runAiConfigMigration } from './db/ai-config-schema';

export async function initializeDatabase() {
  try {
    // Tabla Client
    await db.execute(`
      CREATE TABLE IF NOT EXISTS client (
        id TEXT PRIMARY KEY,
        name TEXT,
        billing_address TEXT,
        billing_email TEXT,
        status TEXT DEFAULT 'ACTIVO'
      )
    `);

    // Tabla Cost Center (Sucursales)
    await db.execute(`
      CREATE TABLE IF NOT EXISTS cost_center (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        district TEXT,
        latitude REAL,
        longitude REAL,
        contact_phone TEXT,
        FOREIGN KEY (client_id) REFERENCES client(id)
      )
    `);

    // Tabla Type Equipment
    await db.execute(`
      CREATE TABLE IF NOT EXISTS type_equipment (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL
      )
    `);

    // Tabla Model
    await db.execute(`
      CREATE TABLE IF NOT EXISTS model (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL
      )
    `);

    // Tabla Operation Mode
    await db.execute(`
      CREATE TABLE IF NOT EXISTS operation_mode (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL
      )
    `);

    // Tabla Environment
    await db.execute(`
      CREATE TABLE IF NOT EXISTS environment (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL
      )
    `);

    // Tabla Control Type
    await db.execute(`
      CREATE TABLE IF NOT EXISTS control_type (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL
      )
    `);

    // Tabla Maintenance Plans
    await db.execute(`
      CREATE TABLE IF NOT EXISTS maintenance_plans (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        frequency TEXT,
        is_active INTEGER DEFAULT 1
      )
    `);

    // Tabla Equipment
    await db.execute(`
      CREATE TABLE IF NOT EXISTS equipment (
        id TEXT PRIMARY KEY,
        cost_center_id TEXT NOT NULL,
        code_sap_equipment TEXT NOT NULL,
        fabric_code TEXT,
        type_equipment_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        status TEXT,
        id_plan TEXT,
        reference_photos TEXT DEFAULT '[]',
        operation_mode_id TEXT,
        environment_id TEXT,
        control_type_id TEXT,
        capacity_kg INTEGER,
        speed_ms REAL,
        stops INTEGER,
        accesses INTEGER,
        floors INTEGER,
        basements INTEGER,
        FOREIGN KEY (cost_center_id) REFERENCES cost_center(id),
        FOREIGN KEY (type_equipment_id) REFERENCES type_equipment(id),
        FOREIGN KEY (model_id) REFERENCES model(id),
        FOREIGN KEY (operation_mode_id) REFERENCES operation_mode(id),
        FOREIGN KEY (environment_id) REFERENCES environment(id),
        FOREIGN KEY (control_type_id) REFERENCES control_type(id),
        FOREIGN KEY (id_plan) REFERENCES maintenance_plans(id)
      )
    `);

    // Tabla Users
    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE,
        phone TEXT,
        role TEXT NOT NULL CHECK(role IN ('ADMIN', 'TECHNICIAN')),
        sap_employee_id TEXT,
        password TEXT,
        is_active INTEGER DEFAULT 1
      )
    `);

    // Tabla Components
    await db.execute(`
      CREATE TABLE IF NOT EXISTS components (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        model TEXT NOT NULL,
        sap_part_code TEXT,
        description TEXT,
        functionality TEXT,
        maintenance_criteria TEXT,
        risks TEXT,
        is_critical INTEGER DEFAULT 0,
        estimated_cost REAL,
        brand TEXT,
        is_active INTEGER DEFAULT 1
      )
    `);

    // Tabla Work Orders
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_orders (
        id TEXT PRIMARY KEY,
        work_order_type TEXT NOT NULL CHECK(work_order_type IN ('CORRECTIVE', 'EMERGENCY')),
        creation_source TEXT NOT NULL CHECK(creation_source IN ('CALL_CENTER', 'AHEAD', 'TECHNICIAN')),
        client_id TEXT NOT NULL,
        cost_center_id TEXT NOT NULL,
        equipment_id TEXT NOT NULL,
        emergency_type TEXT CHECK(emergency_type IN ('ELEVATOR_STOPPED', 'TRAPPED_PERSONS', 'OTHER_INCIDENT')),
        emergency_justification TEXT,
        corrective_justification TEXT,
        derived_from_work_order_id TEXT,
        sap_order_id TEXT,
        assigned_technician_id TEXT NOT NULL,
        created_by_user_id TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'assigned', 'in_progress', 'completed', 'cancelled')),
        issued_by_notes TEXT,
        signed_at TEXT,
        signature_url TEXT,
        device_info TEXT DEFAULT '{}',
        geolocation TEXT DEFAULT '{}',
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (client_id) REFERENCES client(id),
        FOREIGN KEY (cost_center_id) REFERENCES cost_center(id),
        FOREIGN KEY (equipment_id) REFERENCES equipment(id),
        FOREIGN KEY (derived_from_work_order_id) REFERENCES work_orders(id),
        FOREIGN KEY (assigned_technician_id) REFERENCES users(id),
        FOREIGN KEY (created_by_user_id) REFERENCES users(id)
      )
    `);

    // Tabla Work Order Attachments (directo a OT)
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_order_attachments (
        id TEXT PRIMARY KEY,
        work_order_id TEXT NOT NULL,
        file_url TEXT NOT NULL,
        file_type TEXT DEFAULT 'IMAGE' CHECK(file_type IN ('IMAGE', 'VIDEO')),
        category TEXT DEFAULT 'GENERAL' CHECK(category IN ('BEFORE', 'DURING', 'AFTER', 'EMERGENCY_EVIDENCE')),
        description TEXT,
        uploaded_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
      )
    `);

    // Tabla Equipment Components
    await db.execute(`
      CREATE TABLE IF NOT EXISTS equipment_components (
        id TEXT PRIMARY KEY,
        equipment_id TEXT NOT NULL,
        component_id TEXT NOT NULL,
        installation_date TEXT,
        current_status TEXT DEFAULT 'OK' CHECK(current_status IN ('OK', 'WORN', 'CRITICAL', 'REPLACED')),
        remaining_life_months INTEGER,
        last_inspection_date TEXT,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id),
        FOREIGN KEY (component_id) REFERENCES components(id)
      )
    `);

    // Tabla Component Tasks
    await db.execute(`
      CREATE TABLE IF NOT EXISTS component_tasks (
        id TEXT PRIMARY KEY,
        component_id TEXT NOT NULL,
        task_description TEXT NOT NULL,
        category TEXT,
        is_critical INTEGER DEFAULT 0,
        requires_photo INTEGER DEFAULT 0,
        order_index INTEGER,
        FOREIGN KEY (component_id) REFERENCES components(id)
      )
    `);

    // Tabla Company Profile
    await db.execute(`
      CREATE TABLE IF NOT EXISTS company_profile (
        id TEXT PRIMARY KEY,
        company_name TEXT NOT NULL,
        legal_name TEXT,
        ruc TEXT,
        logo_url TEXT,
        address TEXT,
        phone TEXT,
        fax TEXT,
        email TEXT,
        website TEXT,
        admin_name TEXT,
        admin_title TEXT,
        admin_signature_url TEXT,
        report_header TEXT,
        report_footer TEXT,
        updated_at TEXT DEFAULT (datetime('now'))
      )
    `);

    // Tabla Reports
    await db.execute(`
      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        work_order_id TEXT NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
      )
    `);

    await runMobileV1Migration(db);
    await runAiConfigMigration(db);

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}
