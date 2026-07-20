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

const taskTemplateColumns = {
  scope_type: "TEXT NOT NULL DEFAULT 'WORK_ORDER_TYPE'",
  scope_value: "TEXT NOT NULL DEFAULT ''",
  title: "TEXT NOT NULL DEFAULT ''",
  response_type: "TEXT NOT NULL DEFAULT 'TEXT'",
  required: 'INTEGER NOT NULL DEFAULT 0',
  options_json: "TEXT NOT NULL DEFAULT '[]'",
  requires_photo: 'INTEGER NOT NULL DEFAULT 0',
  photo_category: 'TEXT',
  order_index: 'INTEGER NOT NULL DEFAULT 0',
  template_version: 'INTEGER NOT NULL DEFAULT 1',
  priority: 'INTEGER NOT NULL DEFAULT 0',
  is_active: 'INTEGER NOT NULL DEFAULT 1',
} as const

const workOrderTaskColumns = {
  response_type: "TEXT NOT NULL DEFAULT 'TEXT'",
  required: 'INTEGER NOT NULL DEFAULT 0',
  options_json: "TEXT NOT NULL DEFAULT '[]'",
  photo_category: 'TEXT',
  order_index: 'INTEGER NOT NULL DEFAULT 0',
  template_version: 'INTEGER NOT NULL DEFAULT 1',
} as const

const workOrderTaskResponseColumns = {
  device_id: 'TEXT',
  response_json: 'TEXT',
} as const

const workOrderMaterialColumns = {
  sap_part_code: 'TEXT',
  action_type: 'TEXT',
  observation: 'TEXT',
} as const

const mobileUploadColumns = {
  user_id: 'TEXT',
  device_id: 'TEXT',
  upload_kind: "TEXT NOT NULL DEFAULT 'PHOTO' CHECK(upload_kind IN ('PHOTO', 'SIGNATURE'))",
  category: 'TEXT',
  destination_entity_type: "TEXT NOT NULL DEFAULT 'WORK_ORDER_ATTACHMENT'",
  destination_entity_id: 'TEXT',
  confirmed_at: 'TEXT',
} as const

const mobileV1Statements = [
  `CREATE TABLE IF NOT EXISTS task_templates (
    id TEXT PRIMARY KEY,
    scope_type TEXT NOT NULL CHECK(scope_type IN ('COMPONENT', 'EMERGENCY_TYPE', 'WORK_ORDER_TYPE')),
    scope_value TEXT NOT NULL,
    title TEXT NOT NULL,
    response_type TEXT NOT NULL,
    required INTEGER NOT NULL DEFAULT 0,
    options_json TEXT NOT NULL DEFAULT '[]',
    requires_photo INTEGER NOT NULL DEFAULT 0,
    photo_category TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    template_version INTEGER NOT NULL DEFAULT 1,
    priority INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS work_order_tasks (
    id TEXT PRIMARY KEY,
    work_order_id TEXT NOT NULL,
    template_id TEXT NOT NULL,
    title TEXT NOT NULL,
    response_type TEXT NOT NULL,
    required INTEGER NOT NULL DEFAULT 0,
    options_json TEXT NOT NULL DEFAULT '[]',
    requires_photo INTEGER NOT NULL DEFAULT 0,
    photo_category TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    template_version INTEGER NOT NULL DEFAULT 1,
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
    device_id TEXT,
    response_json TEXT,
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
    sap_part_code TEXT,
    action_type TEXT,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT,
    observation TEXT,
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
    mutation_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    processed_at TEXT NOT NULL DEFAULT (datetime('now')),
    response_json TEXT,
    UNIQUE (user_id, mutation_id)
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
  `CREATE TABLE IF NOT EXISTS mobile_sync_locks (
    lock_key TEXT PRIMARY KEY,
    lease_id TEXT NOT NULL,
    expires_at TEXT NOT NULL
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
    user_id TEXT,
    device_id TEXT,
    work_order_id TEXT,
    work_order_task_id TEXT,
    upload_token_hash TEXT NOT NULL UNIQUE,
    r2_key TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    checksum TEXT,
    upload_kind TEXT NOT NULL CHECK(upload_kind IN ('PHOTO', 'SIGNATURE')),
    category TEXT,
    destination_entity_type TEXT NOT NULL,
    destination_entity_id TEXT,
    expires_at TEXT NOT NULL,
    completed_at TEXT,
    confirmed_at TEXT,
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

const mobileV1PostMigrationStatements = [
  'CREATE INDEX IF NOT EXISTS idx_task_templates_scope_active_priority ON task_templates(scope_type, scope_value, is_active, priority DESC)',
] as const

async function hasColumn(executor: SqlExecutor, table: string, column: string): Promise<boolean> {
  const result = await executor.execute(`PRAGMA table_info(${table})`)
  return result.rows.some((row) => row.name === column)
}

export async function ensureColumn(
  executor: SqlExecutor,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  if (await hasColumn(executor, table, column)) {
    return
  }

  try {
    await executor.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  } catch (error) {
    if (!(await hasColumn(executor, table, column))) {
      throw error
    }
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

  for (const [column, definition] of Object.entries(taskTemplateColumns)) {
    await ensureColumn(executor, 'task_templates', column, definition)
  }

  for (const [column, definition] of Object.entries(workOrderTaskColumns)) {
    await ensureColumn(executor, 'work_order_tasks', column, definition)
  }

  for (const [column, definition] of Object.entries(workOrderTaskResponseColumns)) {
    await ensureColumn(executor, 'work_order_task_responses', column, definition)
  }

  for (const [column, definition] of Object.entries(workOrderMaterialColumns)) {
    await ensureColumn(executor, 'work_order_materials', column, definition)
  }

  for (const [column, definition] of Object.entries(mobileUploadColumns)) {
    await ensureColumn(executor, 'mobile_uploads', column, definition)
  }

  await ensureProcessedMutationScope(executor)

  for (const statement of mobileV1PostMigrationStatements) {
    await executor.execute(statement)
  }
}

async function ensureProcessedMutationScope(executor: SqlExecutor): Promise<void> {
  const indexes = (await executor.execute('PRAGMA index_list(processed_mutations)')).rows
  for (const index of indexes) {
    if (!truthy(index.unique) || typeof index.name !== 'string') continue
    const columns = (await executor.execute(`PRAGMA index_info(${index.name})`)).rows
      .sort((left, right) => numberValue(left.seqno) - numberValue(right.seqno))
      .map((column) => column.name)
    if (columns.length === 2 && columns[0] === 'user_id' && columns[1] === 'mutation_id') return
  }

  await executor.execute('BEGIN IMMEDIATE')
  try {
    await executor.execute(`CREATE TABLE processed_mutations_scoped (
      id TEXT PRIMARY KEY,
      mutation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      processed_at TEXT NOT NULL DEFAULT (datetime('now')),
      response_json TEXT,
      UNIQUE (user_id, mutation_id)
    )`)
    await executor.execute(`INSERT INTO processed_mutations_scoped (id, mutation_id, user_id, processed_at, response_json)
      SELECT id, mutation_id, COALESCE(user_id, ''), processed_at, response_json FROM processed_mutations`)
    await executor.execute('DROP TABLE processed_mutations')
    await executor.execute('ALTER TABLE processed_mutations_scoped RENAME TO processed_mutations')
    await executor.execute('COMMIT')
  } catch (error) {
    try {
      await executor.execute('ROLLBACK')
    } catch {
      // The database may have rolled back the failed DDL statement already.
    }
    throw error
  }
}

function truthy(value: unknown): boolean {
  return value === 1 || value === true || value === '1'
}

function numberValue(value: unknown): number {
  return typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : 0
}
