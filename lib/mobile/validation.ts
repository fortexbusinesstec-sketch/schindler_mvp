import type { MobileMutation, MutationType, PushRequest, ValidationResult } from './contracts'

const MUTATION_TYPES: ReadonlySet<MutationType> = new Set([
  'START_ORDER',
  'SAVE_RESPONSE',
  'ADD_MATERIAL',
  'UPDATE_MATERIAL',
  'REMOVE_MATERIAL',
  'REGISTER_ATTACHMENT',
  'SAVE_SIGNATURE',
  'COMPLETE_ORDER',
])

const UUID_V4_OR_V5 = /^[0-9a-f]{8}-[0-9a-f]{4}-[45][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type LoginRequest = { email: string; password: string; deviceId: string | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseLoginRequest(input: unknown): ValidationResult<LoginRequest> {
  if (!isRecord(input) || typeof input.email !== 'string' || typeof input.password !== 'string') {
    return { ok: false, error: 'email, password and optional device_id are required' }
  }

  if (input.device_id !== undefined && typeof input.device_id !== 'string') {
    return { ok: false, error: 'email, password and optional device_id are required' }
  }

  const email = input.email.trim().toLowerCase()
  if (!email || !input.password) {
    return { ok: false, error: 'email, password and optional device_id are required' }
  }

  return { ok: true, value: { email, password: input.password, deviceId: input.device_id ?? null } }
}

export function parsePullCursor(input: unknown): ValidationResult<number> {
  if (input === null) return { ok: true, value: 0 }
  if (typeof input !== 'string' || !/^(0|[1-9][0-9]*)$/.test(input)) {
    return { ok: false, error: 'cursor must be a non-negative integer' }
  }

  const cursor = Number(input)
  if (!Number.isSafeInteger(cursor)) {
    return { ok: false, error: 'cursor must be a non-negative integer' }
  }

  return { ok: true, value: cursor }
}

export function parsePushRequest(input: unknown): ValidationResult<PushRequest> {
  if (!isRecord(input) || !Array.isArray(input.mutations) || input.mutations.length === 0 || input.mutations.length > 100) {
    return { ok: false, error: 'mutations must contain between 1 and 100 items' }
  }

  const mutations: MobileMutation[] = []
  for (const mutation of input.mutations) {
    if (!isMobileMutation(mutation)) {
      return { ok: false, error: 'each mutation must be valid' }
    }
    mutations.push(mutation)
  }

  return { ok: true, value: { mutations } }
}

function isMobileMutation(input: unknown): input is MobileMutation {
  if (!isRecord(input)) return false

  return (
    typeof input.mutation_id === 'string' &&
    UUID_V4_OR_V5.test(input.mutation_id) &&
    typeof input.work_order_id === 'string' &&
    typeof input.base_revision === 'number' &&
    Number.isSafeInteger(input.base_revision) &&
    input.base_revision >= 0 &&
    typeof input.type === 'string' &&
    MUTATION_TYPES.has(input.type as MutationType) &&
    typeof input.occurred_at === 'string' &&
    isRecord(input.payload)
  )
}
