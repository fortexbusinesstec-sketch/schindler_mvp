export interface SqlExecutor {
  execute(statement: string | { sql: string; args?: unknown[] }): Promise<{
    rows: Array<Record<string, unknown>>
  }>
}

const workOrderColumns = {
  component_id: 'TEXT',
  action_type: 'TEXT',
  server_revision: 'INTEGER NOT NULL DEFAULT 1',
  updated_at: "TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z'",
  review_status: "TEXT NOT NULL DEFAULT 'none'",
} as const

const attachmentColumns = {
  work_order_task_id: 'TEXT',
  r2_key: 'TEXT',
  content_type: 'TEXT',
  file_size: 'INTEGER',
  checksum: 'TEXT',
  confirmed_at: 'TEXT',
} as const

const mobileV1Statements = [
  `CREATE TABLE IF NOT EXISTS task_templates (
    id TEXT PRIMARY KEY,
    component_id TEXT,
    name TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    tasks_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (component_id) REFERENCES components(id)
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_tasks (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL,
    template_id TEXT NOT NULL,
    task_template_id TEXT,
    title TEXT NOT NULL,
    instructions TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    requires_photo INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (work_order_id, template_id),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    FOREIGN KEY (template_id) REFERENCES task_templates(id)
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_task_responses (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL,
    work_order_task_id TEXT NOT NULL,
    response_value TEXT,
    notes TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    FOREIGN KEY (work_order_task_id) REFERENCES work_order_tasks(id)
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_materials (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL,
    component_id TEXT,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    FOREIGN KEY (component_id) REFERENCES components(id)
  )`,
  `CREATE TABLE IF NOT EXISTS mobile_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    device_id TEXT,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    last_used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS processed_mutations (
    id TEXT PRIMARY KEY,
    mutation_id TEXT NOT NULL UNIQUE,
    user_id TEXT,
    processed_at TEXT NOT NULL DEFAULT (datetime('now')),
    response_json TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_conflicts (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL,
    mutation_id TEXT,
    client_revision INTEGER,
    server_revision INTEGER,
    conflict_json TEXT NOT NULL,
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
  )`,
  `CREATE TABLE IF NOT EXISTS mobile_change_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    work_order_id TEXT,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    revision INTEGER NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
  )`,
  `CREATE TABLE IF NOT EXISTS web_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    last_used_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
    metadata_json TEXT NOT NULL DEFAULT '{}',
    FOREIGN KEY (actor_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_signatures (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL UNIQUE,
    signer_name TEXT NOT NULL,
    signer_title TEXT,
    r2_key TEXT NOT NULL,
    signed_at TEXT NOT NULL,
    confirmed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
  )`,
  `CREATE TABLE IF NOT EXISTS mobile_uploads (
    id TEXT PRIMARY KEY,
    work_order_id TEXT,
    work_order_task_id TEXT,
    upload_token_hash TEXT NOT NULL UNIQUE,
    r2_key TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    checksum TEXT,
    expires_at TEXT NOT NULL,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    FOREIGN KEY (work_order_task_id) REFERENCES work_order_tasks(id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_work_order_tasks_work_order_id ON work_order_tasks(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_work_order_task_responses_work_order_id ON work_order_task_responses(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_work_order_materials_work_order_id ON work_order_materials(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_work_order_conflicts_work_order_id ON work_order_conflicts(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_mobile_change_log_work_order_id ON mobile_change_log(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_work_order_signatures_work_order_id ON work_order_signatures(work_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_mobile_uploads_work_order_id ON mobile_uploads(work_order_id)',
] as const

export async function ensureColumn(
  executor: SqlExecutor,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  const result = await executor.execute(`PRAGMA table_info(${table})`)
  const exists = result.rows.some((row) => row.name === column)

  if (!exists) {
    await executor.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

export async function runMobileV1Migration(executor: SqlExecutor): Promise<void> {
  for (const statement of mobileV1Statements) {
    await executor.execute(statement)
  }

  for (const [column, definition] of Object.entries(workOrderColumns)) {
    await ensureColumn(executor, 'work_orders', column, definition)
  }

  for (const [column, definition] of Object.entries(attachmentColumns)) {
    await ensureColumn(executor, 'work_order_attachments', column, definition)
  }
}
