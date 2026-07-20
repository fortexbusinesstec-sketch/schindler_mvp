import { describe, expect, it } from 'vitest'
import { runMobileV1Migration, type SqlExecutor } from '@/lib/db/mobile-v1-schema'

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

    const alterCount = executor.statements.filter((sql) => sql.startsWith('ALTER TABLE')).length
    await runMobileV1Migration(executor)

    expect(executor.statements.filter((sql) => sql.startsWith('ALTER TABLE'))).toHaveLength(alterCount)
  })
})
