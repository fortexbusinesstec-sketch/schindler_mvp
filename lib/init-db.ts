import db from './db';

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
        capacity_kg INTEGER,
        speed_ms REAL,
        stops INTEGER,
        floors INTEGER,
        basements INTEGER,
        status TEXT,
        id_plan TEXT,
        reference_photos TEXT DEFAULT '[]',
        FOREIGN KEY (cost_center_id) REFERENCES cost_center(id),
        FOREIGN KEY (type_equipment_id) REFERENCES type_equipment(id),
        FOREIGN KEY (model_id) REFERENCES model(id),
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
        brand TEXT,
        is_active INTEGER DEFAULT 1
      )
    `);

    // Tabla Work Orders
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_orders (
        id TEXT PRIMARY KEY,
        work_order_type TEXT NOT NULL CHECK(work_order_type IN ('CORRECTIVE', 'EMERGENCY')),
        creation_source TEXT NOT NULL CHECK(creation_source IN ('TECHNICIAN', 'CALL_CENTER', 'SAP')),
        emergency_type TEXT CHECK(emergency_type IN ('ELEVATOR_STOPPED', 'TRAPPED_PERSONS', 'OTHER_INCIDENT')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'assigned', 'in_progress', 'completed', 'cancelled')),
        sap_order_id TEXT,
        assigned_technician_id TEXT NOT NULL,
        issued_by_notes TEXT,
        signed_at TEXT,
        signature_url TEXT,
        device_info TEXT DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (assigned_technician_id) REFERENCES users(id)
      )
    `);

    // Tabla Work Order Equipments
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_order_equipments (
        id TEXT PRIMARY KEY,
        work_order_id TEXT NOT NULL,
        equipment_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'completed', 'skipped')),
        skip_reason TEXT,
        general_observations TEXT,
        geolocation TEXT DEFAULT '{}',
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
        FOREIGN KEY (equipment_id) REFERENCES equipment(id)
      )
    `);

    // Tabla Work Order Tasks
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_order_tasks (
        id TEXT PRIMARY KEY,
        work_order_equipment_id TEXT NOT NULL,
        task_description TEXT NOT NULL,
        category TEXT,
        is_critical INTEGER DEFAULT 0,
        is_completed INTEGER DEFAULT 0,
        observation TEXT,
        evidence_photo_url TEXT,
        requires_photo INTEGER DEFAULT 0,
        completed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        approved_observation TEXT,
        FOREIGN KEY (work_order_equipment_id) REFERENCES work_order_equipments(id)
      )
    `);

    // Tabla Work Order Task Components
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_order_task_components (
        id TEXT PRIMARY KEY,
        work_order_task_id TEXT NOT NULL,
        component_id TEXT NOT NULL,
        quantity INTEGER DEFAULT 1,
        action_type TEXT NOT NULL CHECK(action_type IN ('REPLACEMENT', 'REPAIR', 'SUPPLY')),
        technician_notes TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (work_order_task_id) REFERENCES work_order_tasks(id),
        FOREIGN KEY (component_id) REFERENCES components(id)
      )
    `);

    // Tabla Work Order Attachments
    await db.execute(`
      CREATE TABLE IF NOT EXISTS work_order_attachments (
        id TEXT PRIMARY KEY,
        work_order_equipment_id TEXT NOT NULL,
        file_url TEXT NOT NULL,
        file_type TEXT DEFAULT 'IMAGE' CHECK(file_type IN ('IMAGE', 'VIDEO')),
        category TEXT DEFAULT 'GENERAL' CHECK(category IN ('BEFORE', 'DURING', 'AFTER', 'EMERGENCY_EVIDENCE')),
        description TEXT,
        uploaded_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (work_order_equipment_id) REFERENCES work_order_equipments(id)
      )
    `);

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}
