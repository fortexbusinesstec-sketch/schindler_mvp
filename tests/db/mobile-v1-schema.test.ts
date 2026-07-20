import { describe, expect, it } from 'vitest'
import { ensureColumn, runMobileV1Migration, type SqlExecutor } from '@/lib/db/mobile-v1-schema'

class RecordingExecutor implements SqlExecutor {
  readonly statements: string[] = []
  private readonly columnsByTable = new Map<string, Set<string>>([
    ['work_orders', new Set(['id'])],
    ['work_order_attachments', new Set(['id', 'work_order_id', 'file_url'])],
  ])

  async execute(statement: string | { sql: string; args?: unknown[] }) {
    const sql = typeof statement === 'string' ? statement : statement.sql
    this.statements.push(sql)

    const pragma = /^PRAGMA table_info\((\w+)\)$/i.exec(sql.trim())
    if (pragma) {
      const columns = this.columnsByTable.get(pragma[1]) ?? new Set<string>()
      return { rows: [...columns].map((name) => ({ name })) }
    }

    const alter = /^ALTER TABLE (\w+) ADD COLUMN (\w+)/i.exec(sql.trim())
    if (alter) {
      const columns = this.columnsByTable.get(alter[1]) ?? new Set<string>()
      columns.add(alter[2])
      this.columnsByTable.set(alter[1], columns)
    }

    return { rows: [] }
  }
}

class ConcurrentColumnExecutor implements SqlExecutor {
  readonly statements: string[] = []
  private readonly columns = new Set<string>()

  async execute(statement: string | { sql: string; args?: unknown[] }) {
    const sql = typeof statement === 'string' ? statement : statement.sql
    this.statements.push(sql)

    if (sql.startsWith('PRAGMA')) {
      return { rows: [...this.columns].map((name) => ({ name })) }
    }

    if (sql.startsWith('ALTER TABLE')) {
      this.columns.add('new_column')
      throw new Error('duplicate column name: new_column')
    }

    return { rows: [] }
  }
}

class FailingColumnExecutor implements SqlExecutor {
  async execute(statement: string | { sql: string; args?: unknown[] }) {
    const sql = typeof statement === 'string' ? statement : statement.sql

    if (sql.startsWith('PRAGMA')) {
      return { rows: [] }
    }

    throw new Error('database unavailable')
  }
}

describe('runMobileV1Migration', () => {
  it('creates the mobile schema and skips existing columns on a second run', async () => {
    const executor = new RecordingExecutor()

    await runMobileV1Migration(executor)

    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS task_templates'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_tasks'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_task_responses'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_materials'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_sessions'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS processed_mutations'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_conflicts'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_change_log'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS web_sessions'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS audit_events'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_signatures'))
    expect(executor.statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_uploads'))
    expect(executor.statements.some((sql) => sql.includes('ADD COLUMN component_id TEXT'))).toBe(true)

    const taskTemplates = executor.statements.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS task_templates'))
    expect(taskTemplates).toContain('scope_type TEXT NOT NULL')
    expect(taskTemplates).toContain('scope_value TEXT NOT NULL')
    expect(taskTemplates).toContain('title TEXT NOT NULL')
    expect(taskTemplates).toContain('response_type TEXT NOT NULL')
    expect(taskTemplates).toContain('required INTEGER NOT NULL')
    expect(taskTemplates).toContain('options_json TEXT')
    expect(taskTemplates).toContain('requires_photo INTEGER NOT NULL')
    expect(taskTemplates).toContain('photo_category TEXT')
    expect(taskTemplates).toContain('order_index INTEGER NOT NULL')
    expect(taskTemplates).toContain('template_version INTEGER NOT NULL')
    expect(taskTemplates).toContain('priority INTEGER NOT NULL')
    expect(taskTemplates).toContain('is_active INTEGER NOT NULL')
    expect(executor.statements).toContainEqual(expect.stringContaining('idx_task_templates_scope_active_priority'))
    expect(executor.statements.findIndex((sql) => sql.includes('ALTER TABLE task_templates ADD COLUMN scope_type')))
      .toBeLessThan(executor.statements.findIndex((sql) => sql.includes('idx_task_templates_scope_active_priority')))

    const tasks = executor.statements.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS work_order_tasks'))
    expect(tasks).toContain('work_order_id TEXT NOT NULL')
    expect(tasks).toContain('template_id TEXT NOT NULL')
    expect(tasks).toContain('title TEXT NOT NULL')
    expect(tasks).toContain('response_type TEXT NOT NULL')
    expect(tasks).toContain('required INTEGER NOT NULL')
    expect(tasks).toContain('options_json TEXT')
    expect(tasks).toContain('requires_photo INTEGER NOT NULL')
    expect(tasks).toContain('photo_category TEXT')
    expect(tasks).toContain('order_index INTEGER NOT NULL')
    expect(tasks).toContain('template_version INTEGER NOT NULL')

    const responses = executor.statements.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS work_order_task_responses'))
    expect(responses).toContain('device_id TEXT')
    expect(responses).toContain('response_json TEXT')

    const materials = executor.statements.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS work_order_materials'))
    expect(materials).toContain('sap_part_code TEXT')
    expect(materials).toContain('action_type TEXT')
    expect(materials).toContain('observation TEXT')

    const uploads = executor.statements.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS mobile_uploads'))
    expect(uploads).toContain("upload_kind TEXT NOT NULL CHECK(upload_kind IN ('PHOTO', 'SIGNATURE'))")
    expect(uploads).toContain('category TEXT')
    expect(uploads).toContain('destination_entity_type TEXT NOT NULL')

    const alterCount = executor.statements.filter((sql) => sql.startsWith('ALTER TABLE')).length
    await runMobileV1Migration(executor)

    expect(executor.statements.filter((sql) => sql.startsWith('ALTER TABLE'))).toHaveLength(alterCount)
  })
})

describe('ensureColumn', () => {
  it('accepts a concurrent column addition after ALTER fails', async () => {
    const executor = new ConcurrentColumnExecutor()

    await expect(ensureColumn(executor, 'work_orders', 'new_column', 'TEXT')).resolves.toBeUndefined()
    expect(executor.statements).toEqual([
      'PRAGMA table_info(work_orders)',
      'ALTER TABLE work_orders ADD COLUMN new_column TEXT',
      'PRAGMA table_info(work_orders)',
    ])
  })

  it('rethrows an ALTER error when the column is still absent', async () => {
    await expect(ensureColumn(new FailingColumnExecutor(), 'work_orders', 'new_column', 'TEXT'))
      .rejects.toThrow('database unavailable')
  })
})
