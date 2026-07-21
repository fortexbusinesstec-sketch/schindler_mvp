import type { Client } from '@libsql/client'

import { db } from '@/lib/db'

export type TemplateScope =
  | { type: 'COMPONENT'; value: string }
  | { type: 'EMERGENCY_TYPE'; value: string }
  | { type: 'WORK_ORDER_TYPE'; value: 'CORRECTIVE' | 'EMERGENCY' }

export interface TaskTemplate {
  id: string
  scopeType: TemplateScope['type']
  scopeValue: string
  title: string
  responseType: string
  required: boolean
  optionsJson: string
  requiresPhoto: boolean
  photoCategory: string | null
  orderIndex: number
  templateVersion: number
}

export interface TaskTemplateSelectionInput {
  workOrderType: 'CORRECTIVE' | 'EMERGENCY'
  componentId?: string | null
  emergencyType?: string | null
}

export type TaskTemplateDatabase = Pick<Client, 'execute'>

export async function selectTaskTemplate(
  input: TaskTemplateSelectionInput,
  client: TaskTemplateDatabase = db,
): Promise<TaskTemplate[]> {
  for (const scope of scopesFor(input)) {
    const result = await client.execute({
      sql: `SELECT id, scope_type, scope_value, title, response_type, required, options_json,
                   requires_photo, photo_category, order_index, template_version
            FROM task_templates
            WHERE scope_type = ?
              AND scope_value = ?
              AND is_active = 1
            ORDER BY priority DESC, order_index ASC, id ASC`,
      args: [scope.type, scope.value],
    })
    if (result.rows.length > 0) {
      return result.rows.map(toTaskTemplate)
    }
  }

  return []
}

export function scopesFor(input: TaskTemplateSelectionInput): TemplateScope[] {
  const scopes: TemplateScope[] = []

  if (input.workOrderType === 'CORRECTIVE' && input.componentId) {
    scopes.push({ type: 'COMPONENT', value: input.componentId })
  }
  if (input.workOrderType === 'EMERGENCY' && input.emergencyType) {
    scopes.push({ type: 'EMERGENCY_TYPE', value: input.emergencyType })
  }
  scopes.push({ type: 'WORK_ORDER_TYPE', value: input.workOrderType })

  return scopes
}

function toTaskTemplate(row: Record<string, unknown>): TaskTemplate {
  return {
    id: requiredString(row.id, 'task_templates.id'),
    scopeType: requiredScopeType(row.scope_type),
    scopeValue: requiredString(row.scope_value, 'task_templates.scope_value'),
    title: requiredString(row.title, 'task_templates.title'),
    responseType: requiredString(row.response_type, 'task_templates.response_type'),
    required: row.required === 1 || row.required === '1' || row.required === true,
    optionsJson: requiredString(row.options_json, 'task_templates.options_json'),
    requiresPhoto: row.requires_photo === 1 || row.requires_photo === '1' || row.requires_photo === true,
    photoCategory: typeof row.photo_category === 'string' ? row.photo_category : null,
    orderIndex: requiredNumber(row.order_index, 'task_templates.order_index'),
    templateVersion: requiredNumber(row.template_version, 'task_templates.template_version'),
  }
}

function requiredScopeType(value: unknown): TemplateScope['type'] {
  if (value === 'COMPONENT' || value === 'EMERGENCY_TYPE' || value === 'WORK_ORDER_TYPE') return value
  throw new Error('Expected task_templates.scope_type to be a valid scope type')
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Expected ${field} to be a string`)
  return value
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  throw new Error(`Expected ${field} to be a number`)
}
