import type { InStatement } from '@libsql/client'

/** Stable IDs so seed/migrate stay idempotent across environments. */
export interface DefaultTaskTemplate {
  id: string
  scopeType: 'WORK_ORDER_TYPE' | 'EMERGENCY_TYPE' | 'COMPONENT'
  scopeValue: string
  title: string
  responseType: 'BOOLEAN' | 'TEXT' | 'NUMBER' | 'SINGLE_CHOICE'
  required: boolean
  optionsJson: string
  requiresPhoto: boolean
  photoCategory: 'BEFORE' | 'DURING' | 'AFTER' | 'EMERGENCY_EVIDENCE' | null
  orderIndex: number
  templateVersion: number
  priority: number
}

export const DEFAULT_TASK_TEMPLATES: DefaultTaskTemplate[] = [
  {
    id: 'tpl-corrective-verify-symptom',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'CORRECTIVE',
    title: 'Verificar síntoma reportado',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 10,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-corrective-inspect-component',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'CORRECTIVE',
    title: 'Inspeccionar componente afectado',
    responseType: 'TEXT',
    required: true,
    optionsJson: '[]',
    requiresPhoto: true,
    photoCategory: 'BEFORE',
    orderIndex: 20,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-corrective-perform-action',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'CORRECTIVE',
    title: 'Ejecutar acción correctiva',
    responseType: 'TEXT',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 30,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-corrective-verify-operation',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'CORRECTIVE',
    title: 'Probar funcionamiento',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 40,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-corrective-photo-after',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'CORRECTIVE',
    title: 'Foto de evidencia posterior',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: true,
    photoCategory: 'AFTER',
    orderIndex: 50,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-emergency-site-safety',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'EMERGENCY',
    title: 'Evaluar seguridad del sitio',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 10,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-emergency-document-condition',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'EMERGENCY',
    title: 'Documentar condición de emergencia',
    responseType: 'TEXT',
    required: true,
    optionsJson: '[]',
    requiresPhoto: true,
    photoCategory: 'EMERGENCY_EVIDENCE',
    orderIndex: 20,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-emergency-intervention',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'EMERGENCY',
    title: 'Ejecutar intervención de emergencia',
    responseType: 'TEXT',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 30,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-emergency-verify-safe',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'EMERGENCY',
    title: 'Verificar operación segura',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: false,
    photoCategory: null,
    orderIndex: 40,
    templateVersion: 1,
    priority: 0,
  },
  {
    id: 'tpl-emergency-photo-after',
    scopeType: 'WORK_ORDER_TYPE',
    scopeValue: 'EMERGENCY',
    title: 'Foto de evidencia posterior',
    responseType: 'BOOLEAN',
    required: true,
    optionsJson: '[]',
    requiresPhoto: true,
    photoCategory: 'AFTER',
    orderIndex: 50,
    templateVersion: 1,
    priority: 0,
  },
]

export function defaultTaskTemplateInsertStatements(): InStatement[] {
  return DEFAULT_TASK_TEMPLATES.map((template) => ({
    sql: `INSERT OR IGNORE INTO task_templates (
            id, scope_type, scope_value, title, response_type, required, options_json,
            requires_photo, photo_category, order_index, template_version, priority, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    args: [
      template.id,
      template.scopeType,
      template.scopeValue,
      template.title,
      template.responseType,
      template.required ? 1 : 0,
      template.optionsJson,
      template.requiresPhoto ? 1 : 0,
      template.photoCategory,
      template.orderIndex,
      template.templateVersion,
      template.priority,
    ],
  }))
}
