export type MutationType =
  | 'START_ORDER'
  | 'SAVE_RESPONSE'
  | 'ADD_MATERIAL'
  | 'UPDATE_MATERIAL'
  | 'REMOVE_MATERIAL'
  | 'REGISTER_ATTACHMENT'
  | 'SAVE_SIGNATURE'
  | 'COMPLETE_ORDER'

export interface MobileMutation {
  mutation_id: string
  work_order_id: string
  base_revision: number
  type: MutationType
  occurred_at: string
  payload: Record<string, unknown>
}

export interface PushRequest {
  mutations: MobileMutation[]
}

export interface MutationResult {
  mutation_id: string
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected'
  server_revision: number
  message?: string
}

export interface MobileWorkOrderPayload {
  id: string
  server_revision: number
  status: string
  review_status: 'none' | 'pending' | 'resolved'
  work_order_type: 'CORRECTIVE' | 'EMERGENCY'
  visit_date_time: string | null
  client: { id: string; name: string }
  cost_center: { id: string; name: string; address: string }
  equipment: { id: string; code: string; type: string | null }
  component: { id: string; name: string; sap_part_code: string | null } | null
  action_type: 'REPLACEMENT' | 'REPAIR' | 'SUPPLY' | null
  tasks: Array<{
    id: string
    title: string
    response_type: 'BOOLEAN' | 'TEXT' | 'NUMBER' | 'SINGLE_CHOICE'
    required: boolean
    options: string[]
    requires_photo: boolean
    photo_category: 'BEFORE' | 'DURING' | 'AFTER' | 'EMERGENCY_EVIDENCE' | null
    order_index: number
    template_version: number
  }>
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string }
