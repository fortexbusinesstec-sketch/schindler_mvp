import type { Client } from '@libsql/client'

import { db } from '@/lib/db'
import { defaultTaskTemplateInsertStatements, DEFAULT_TASK_TEMPLATES } from '@/lib/mobile/orders/default-task-templates'

export type SeedTaskTemplatesDatabase = Pick<Client, 'batch' | 'execute'>

export interface SeedTaskTemplatesResult {
  insertedOrPresent: number
  templateIds: string[]
}

export async function seedDefaultTaskTemplates(
  client: SeedTaskTemplatesDatabase = db,
): Promise<SeedTaskTemplatesResult> {
  const statements = defaultTaskTemplateInsertStatements()
  if (statements.length > 0) {
    await client.batch(statements, 'write')
  }
  return {
    insertedOrPresent: DEFAULT_TASK_TEMPLATES.length,
    templateIds: DEFAULT_TASK_TEMPLATES.map((template) => template.id),
  }
}

export async function countActiveTaskTemplates(
  client: Pick<Client, 'execute'> = db,
): Promise<number> {
  const result = await client.execute(
    `SELECT COUNT(*) AS count FROM task_templates WHERE is_active = 1`,
  )
  const value = result.rows[0]?.count
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}
