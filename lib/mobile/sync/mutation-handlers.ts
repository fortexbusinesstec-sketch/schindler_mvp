import { createHash } from 'node:crypto'

import type { InStatement, Transaction } from '@libsql/client'

import type { MobileMutation, MutationType } from '@/lib/mobile/contracts'

export type OrderSnapshot = {
  id: string
  assignedTechnicianId: string
  status: string
  revision: number
}

export type MutationTransaction = Pick<Transaction, 'execute'>

export type ParsedMutationPayload =
  | { type: 'START_ORDER'; value: StartOrderPayload }
  | { type: 'SAVE_RESPONSE'; value: SaveResponsePayload }
  | { type: 'ADD_MATERIAL'; value: AddMaterialPayload }
  | { type: 'UPDATE_MATERIAL'; value: UpdateMaterialPayload }
  | { type: 'REMOVE_MATERIAL'; value: RemoveMaterialPayload }
  | { type: 'REGISTER_ATTACHMENT'; value: RegisterAttachmentPayload }
  | { type: 'SAVE_SIGNATURE'; value: SaveSignaturePayload }
  | { type: 'COMPLETE_ORDER'; value: Record<string, never> }

export type HandlerContext = {
  transaction: MutationTransaction
  mutation: MobileMutation
  payload: ParsedMutationPayload
  order: OrderSnapshot
  userId: string
  deviceId: string | null
}

export type HandlerWrite = {
  operation: MutationType
  payload: Record<string, unknown>
  statements: InStatement[]
}

export type MutationHandler = (context: HandlerContext) => Promise<HandlerWrite>

export class RejectedMutationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RejectedMutationError'
  }
}

type StartOrderPayload =
  | { latitude: number; longitude: number; accuracy_meters?: number; location_justification?: string }
  | { location_justification: string }
type SaveResponsePayload = { task_id: string; response: unknown; notes: string | null; task_template_version: number }
type AddMaterialPayload = {
  material_id: string | null
  component_id: string | null
  sap_part_code: string | null
  action_type: string | null
  description: string
  quantity: number
  unit: string | null
  observation: string | null
}
type UpdateMaterialPayload = {
  material_id: string
  description: string
  quantity: number
  unit: string | null
  observation: string | null
  component_id: string | null
  sap_part_code: string | null
  action_type: string | null
}
type RemoveMaterialPayload = { material_id: string }
type RegisterAttachmentPayload = { attachment_id: string; task_id: string | null; category: string | null }
type SaveSignaturePayload = { upload_id: string; signer_name: string; signer_title: string | null }

type PayloadByType = {
  START_ORDER: StartOrderPayload
  SAVE_RESPONSE: SaveResponsePayload
  ADD_MATERIAL: AddMaterialPayload
  UPDATE_MATERIAL: UpdateMaterialPayload
  REMOVE_MATERIAL: RemoveMaterialPayload
  REGISTER_ATTACHMENT: RegisterAttachmentPayload
  SAVE_SIGNATURE: SaveSignaturePayload
  COMPLETE_ORDER: Record<string, never>
}

export function parseMutationPayload(mutation: MobileMutation): ParsedMutationPayload {
  const payload = mutation.payload
  switch (mutation.type) {
    case 'START_ORDER':
      return { type: mutation.type, value: startOrderPayload(payload) }
    case 'SAVE_RESPONSE':
      return { type: mutation.type, value: saveResponsePayload(payload) }
    case 'ADD_MATERIAL':
      return { type: mutation.type, value: addMaterialPayload(payload) }
    case 'UPDATE_MATERIAL':
      return { type: mutation.type, value: updateMaterialPayload(payload) }
    case 'REMOVE_MATERIAL':
      return { type: mutation.type, value: removeMaterialPayload(payload) }
    case 'REGISTER_ATTACHMENT':
      return { type: mutation.type, value: registerAttachmentPayload(payload) }
    case 'SAVE_SIGNATURE':
      return { type: mutation.type, value: saveSignaturePayload(payload) }
    case 'COMPLETE_ORDER':
      return { type: mutation.type, value: {} }
  }
}

export const handlers: Record<MutationType, MutationHandler> = {
  START_ORDER: handleStartOrder,
  SAVE_RESPONSE: handleSaveResponse,
  ADD_MATERIAL: handleAddMaterial,
  UPDATE_MATERIAL: handleUpdateMaterial,
  REMOVE_MATERIAL: handleRemoveMaterial,
  REGISTER_ATTACHMENT: handleRegisterAttachment,
  SAVE_SIGNATURE: handleSaveSignature,
  COMPLETE_ORDER: handleCompleteOrder,
}

export type MutationTarget = { kind: 'task' | 'material'; id: string }

export function targetForPayload(
  payload: ParsedMutationPayload,
  userId: string,
  workOrderId: string,
  mutationId: string,
): MutationTarget | null {
  switch (payload.type) {
    case 'SAVE_RESPONSE':
      return { kind: 'task', id: payload.value.task_id }
    case 'ADD_MATERIAL':
      return {
        kind: 'material',
        id: payload.value.material_id ?? scopedEntityId('material', userId, workOrderId, mutationId),
      }
    case 'UPDATE_MATERIAL':
    case 'REMOVE_MATERIAL':
      return { kind: 'material', id: payload.value.material_id }
    default:
      return null
  }
}

async function handleStartOrder(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'START_ORDER')
  return {
    operation: 'START_ORDER',
    payload,
    statements: [{
      sql: `UPDATE work_orders
            SET status = 'in_progress', started_at = COALESCE(started_at, ?), geolocation = ?
            WHERE id = ?`,
      args: [context.mutation.occurred_at, JSON.stringify(payload), context.order.id],
    }],
  }
}

async function handleSaveResponse(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'SAVE_RESPONSE')
  const task = (await context.transaction.execute({
    sql: `SELECT id, response_type, options_json, template_version
          FROM work_order_tasks
          WHERE id = ? AND work_order_id = ?`,
    args: [payload.task_id, context.order.id],
  })).rows[0]
  if (!task) throw new RejectedMutationError('Task does not belong to this work order')
  if (numberValue(task.template_version) !== payload.task_template_version) {
    throw new RejectedMutationError('Task rules have changed')
  }
  validateResponse(task.response_type, task.options_json, payload.response)

  return {
    operation: 'SAVE_RESPONSE',
    payload,
    statements: [{
      sql: `INSERT INTO work_order_task_responses (
              id, work_order_id, work_order_task_id, device_id, response_json, notes, completed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        scopedEntityId('response', context.userId, context.order.id, context.mutation.mutation_id),
        context.order.id,
        payload.task_id,
        context.deviceId,
        JSON.stringify(payload.response),
        payload.notes,
        context.mutation.occurred_at,
      ],
    }],
  }
}

async function handleAddMaterial(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'ADD_MATERIAL')
  const materialId =
    payload.material_id ?? scopedEntityId('material', context.userId, context.order.id, context.mutation.mutation_id)

  if (payload.material_id) {
    const existing = (await context.transaction.execute({
      sql: 'SELECT id FROM work_order_materials WHERE id = ?',
      args: [payload.material_id],
    })).rows[0]
    if (existing) throw new RejectedMutationError('Material id already exists')
  }

  return {
    operation: 'ADD_MATERIAL',
    payload: { ...payload, material_id: materialId },
    statements: [{
      sql: `INSERT INTO work_order_materials (
              id, work_order_id, component_id, sap_part_code, action_type, description, quantity, unit, observation
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        materialId,
        context.order.id,
        payload.component_id,
        payload.sap_part_code,
        payload.action_type,
        payload.description,
        payload.quantity,
        payload.unit,
        payload.observation,
      ],
    }],
  }
}

async function handleUpdateMaterial(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'UPDATE_MATERIAL')
  const material = (await context.transaction.execute({
    sql: 'SELECT id FROM work_order_materials WHERE id = ? AND work_order_id = ?',
    args: [payload.material_id, context.order.id],
  })).rows[0]
  if (!material) throw new RejectedMutationError('Material does not belong to this work order')
  return {
    operation: 'UPDATE_MATERIAL',
    payload,
    statements: [{
      sql: `UPDATE work_order_materials
            SET description = ?, quantity = ?, unit = ?, observation = ?,
                component_id = ?, sap_part_code = ?, action_type = ?
            WHERE id = ? AND work_order_id = ?`,
      args: [
        payload.description,
        payload.quantity,
        payload.unit,
        payload.observation,
        payload.component_id,
        payload.sap_part_code,
        payload.action_type,
        payload.material_id,
        context.order.id,
      ],
    }],
  }
}

async function handleRemoveMaterial(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'REMOVE_MATERIAL')
  const material = (await context.transaction.execute({
    sql: 'SELECT id FROM work_order_materials WHERE id = ? AND work_order_id = ?',
    args: [payload.material_id, context.order.id],
  })).rows[0]
  if (!material) throw new RejectedMutationError('Material does not belong to this work order')
  return {
    operation: 'REMOVE_MATERIAL',
    payload,
    statements: [{ sql: 'DELETE FROM work_order_materials WHERE id = ? AND work_order_id = ?', args: [payload.material_id, context.order.id] }],
  }
}

async function handleRegisterAttachment(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'REGISTER_ATTACHMENT')
  const attachment = (await context.transaction.execute({
    sql: `SELECT id, work_order_task_id, category FROM work_order_attachments
          WHERE id = ? AND work_order_id = ? AND confirmed_at IS NOT NULL`,
    args: [payload.attachment_id, context.order.id],
  })).rows[0]
  if (!attachment) throw new RejectedMutationError('Attachment is not confirmed for this work order')
  if (payload.task_id !== attachment.work_order_task_id || payload.category !== attachment.category) {
    throw new RejectedMutationError('Confirmed attachment provenance cannot be changed')
  }
  return {
    operation: 'REGISTER_ATTACHMENT',
    payload,
    statements: [{
      sql: 'UPDATE work_order_attachments SET id = id WHERE id = ? AND work_order_id = ?',
      args: [payload.attachment_id, context.order.id],
    }],
  }
}

async function handleSaveSignature(context: HandlerContext): Promise<HandlerWrite> {
  const payload = valueFor(context, 'SAVE_SIGNATURE')
  const upload = (await context.transaction.execute({
    sql: `SELECT r2_key FROM mobile_uploads
          WHERE id = ? AND user_id = ? AND device_id IS ? AND work_order_id = ?
            AND upload_kind = 'SIGNATURE' AND destination_entity_type = 'WORK_ORDER_SIGNATURE'
            AND destination_entity_id = ? AND completed_at IS NOT NULL AND confirmed_at IS NOT NULL`,
    args: [payload.upload_id, context.userId, context.deviceId, context.order.id, context.order.id],
  })).rows[0]
  if (!upload || typeof upload.r2_key !== 'string') {
    throw new RejectedMutationError('Signature upload is not confirmed for this technician and work order')
  }
  const signature = (await context.transaction.execute({
    sql: `SELECT id FROM work_order_signatures
          WHERE work_order_id = ? AND r2_key = ? AND confirmed_at IS NOT NULL`,
    args: [context.order.id, upload.r2_key],
  })).rows[0]
  if (!signature) throw new RejectedMutationError('Signature has not been published by upload confirmation')
  return {
    operation: 'SAVE_SIGNATURE',
    payload,
    statements: [{
      sql: `UPDATE work_order_signatures
            SET signer_name = ?, signer_title = ?
            WHERE id = ? AND work_order_id = ? AND r2_key = ? AND confirmed_at IS NOT NULL`,
      args: [
        payload.signer_name,
        payload.signer_title,
        signature.id,
        context.order.id,
        upload.r2_key,
      ],
    }],
  }
}

async function handleCompleteOrder(context: HandlerContext): Promise<HandlerWrite> {
  const requiredResponse = (await context.transaction.execute({
    sql: `SELECT 1 FROM work_order_tasks AS task
          WHERE task.work_order_id = ? AND task.required = 1
            AND NOT EXISTS (
              SELECT 1 FROM work_order_task_responses AS response
              WHERE response.work_order_task_id = task.id AND response.completed_at IS NOT NULL
            ) LIMIT 1`,
    args: [context.order.id],
  })).rows[0]
  if (requiredResponse) throw new RejectedMutationError('Required task responses are incomplete')

  const requiredPhoto = (await context.transaction.execute({
    sql: `SELECT 1 FROM work_order_tasks AS task
          WHERE task.work_order_id = ? AND task.requires_photo = 1
            AND NOT EXISTS (
              SELECT 1 FROM work_order_attachments AS attachment
              WHERE attachment.work_order_id = task.work_order_id
                AND attachment.work_order_task_id = task.id
                AND attachment.confirmed_at IS NOT NULL
                AND (task.photo_category IS NULL OR attachment.category = task.photo_category)
            ) LIMIT 1`,
    args: [context.order.id],
  })).rows[0]
  if (requiredPhoto) throw new RejectedMutationError('Required task photos are incomplete')

  const signature = (await context.transaction.execute({
    sql: `SELECT 1 FROM work_order_signatures
          WHERE work_order_id = ? AND confirmed_at IS NOT NULL LIMIT 1`,
    args: [context.order.id],
  })).rows[0]
  if (!signature) throw new RejectedMutationError('A confirmed signature is required')

  return {
    operation: 'COMPLETE_ORDER',
    payload: {},
    statements: [{
      sql: `UPDATE work_orders SET status = 'completed', completed_at = ? WHERE id = ?`,
      args: [context.mutation.occurred_at, context.order.id],
    }],
  }
}

function valueFor<Type extends keyof PayloadByType>(
  context: HandlerContext,
  type: Type,
): PayloadByType[Type] {
  if (context.payload.type !== type) throw new Error(`Expected ${type} payload`)
  return context.payload.value as PayloadByType[Type]
}

function startOrderPayload(payload: Record<string, unknown>): StartOrderPayload {
  const hasLatitude = payload.latitude !== undefined
  const hasLongitude = payload.longitude !== undefined
  const justificationRaw = payload.location_justification
  const hasJustification = justificationRaw !== undefined && justificationRaw !== null

  if (!hasLatitude && !hasLongitude) {
    if (!hasJustification) throw rejected('GPS coordinates or location_justification is required')
    const location_justification = nonEmptyString(justificationRaw, 'location_justification')
    return { location_justification }
  }

  if (hasLatitude !== hasLongitude) throw rejected('GPS coordinates are incomplete')

  const latitude = finiteNumber(payload.latitude, 'latitude')
  const longitude = finiteNumber(payload.longitude, 'longitude')
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw rejected('GPS coordinates are invalid')
  const accuracy = optionalFiniteNumber(payload.accuracy_meters, 'accuracy_meters')
  if (accuracy !== undefined && accuracy < 0) throw rejected('GPS accuracy must be non-negative')

  const result: {
    latitude: number
    longitude: number
    accuracy_meters?: number
    location_justification?: string
  } = { latitude, longitude }
  if (accuracy !== undefined) result.accuracy_meters = accuracy
  if (hasJustification) {
    result.location_justification = nonEmptyString(justificationRaw, 'location_justification')
  }
  return result
}

function saveResponsePayload(payload: Record<string, unknown>): SaveResponsePayload {
  return {
    task_id: nonEmptyString(payload.task_id, 'task_id'),
    response: requiredValue(payload.response, 'response'),
    notes: optionalString(payload.notes, 'notes'),
    task_template_version: nonNegativeInteger(payload.task_template_version, 'task_template_version'),
  }
}

function addMaterialPayload(payload: Record<string, unknown>): AddMaterialPayload {
  // Note-style annotations may omit quantity; default to 1 for field technicians.
  const quantity = optionalFiniteNumber(payload.quantity, 'quantity') ?? 1
  if (quantity <= 0) throw rejected('quantity must be greater than zero')
  return {
    material_id: optionalString(payload.material_id, 'material_id'),
    component_id: optionalString(payload.component_id, 'component_id'),
    sap_part_code: optionalString(payload.sap_part_code, 'sap_part_code'),
    action_type: optionalString(payload.action_type, 'action_type'),
    description: nonEmptyString(payload.description, 'description'),
    quantity,
    unit: optionalString(payload.unit, 'unit'),
    observation: optionalString(payload.observation, 'observation'),
  }
}

function updateMaterialPayload(payload: Record<string, unknown>): UpdateMaterialPayload {
  const quantity = optionalFiniteNumber(payload.quantity, 'quantity') ?? 1
  if (quantity <= 0) throw rejected('quantity must be greater than zero')
  return {
    material_id: nonEmptyString(payload.material_id, 'material_id'),
    description: nonEmptyString(payload.description, 'description'),
    quantity,
    unit: optionalString(payload.unit, 'unit'),
    observation: optionalString(payload.observation, 'observation'),
    component_id: optionalString(payload.component_id, 'component_id'),
    sap_part_code: optionalString(payload.sap_part_code, 'sap_part_code'),
    action_type: optionalString(payload.action_type, 'action_type'),
  }
}

function removeMaterialPayload(payload: Record<string, unknown>): RemoveMaterialPayload {
  return { material_id: nonEmptyString(payload.material_id, 'material_id') }
}

function registerAttachmentPayload(payload: Record<string, unknown>): RegisterAttachmentPayload {
  return {
    attachment_id: nonEmptyString(payload.attachment_id, 'attachment_id'),
    task_id: optionalString(payload.task_id, 'task_id'),
    category: optionalString(payload.category, 'category'),
  }
}

function saveSignaturePayload(payload: Record<string, unknown>): SaveSignaturePayload {
  return {
    upload_id: nonEmptyString(payload.upload_id, 'upload_id'),
    signer_name: nonEmptyString(payload.signer_name, 'signer_name'),
    signer_title: optionalString(payload.signer_title, 'signer_title'),
  }
}

function scopedEntityId(kind: 'response' | 'material' | 'signature', userId: string, workOrderId: string, mutationId: string): string {
  const digest = createHash('sha256').update(JSON.stringify([kind, userId, workOrderId, mutationId])).digest('hex')
  return `${kind}:${digest}`
}

function validateResponse(responseType: unknown, optionsJson: unknown, response: unknown): void {
  switch (responseType) {
    case 'BOOLEAN':
      if (typeof response !== 'boolean') throw rejected('Response must be a boolean')
      return
    case 'TEXT':
      if (typeof response !== 'string') throw rejected('Response must be text')
      return
    case 'NUMBER':
      if (typeof response !== 'number' || !Number.isFinite(response)) throw rejected('Response must be a finite number')
      return
    case 'SINGLE_CHOICE': {
      if (typeof response !== 'string') throw rejected('Response must be a valid choice')
      const options = stringOptions(optionsJson)
      if (!options.includes(response)) throw rejected('Response must be a valid choice')
      return
    }
    default:
      throw rejected('Task response type is invalid')
  }
}

function stringOptions(value: unknown): string[] {
  if (typeof value !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string') ? parsed : []
  } catch {
    return []
  }
}

function requiredValue(value: unknown, field: string): unknown {
  if (value === undefined || value === null) throw rejected(`${field} is required`)
  return value
}

function nonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw rejected(`${field} is required`)
  return value.trim()
}

function optionalString(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw rejected(`${field} must be a string`)
  return value
}

function finiteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw rejected(`${field} must be a finite number`)
  return value
}

function optionalFiniteNumber(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined
  return finiteNumber(value, field)
}

function nonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw rejected(`${field} must be a non-negative integer`)
  return value
}

function numberValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Expected numeric server value')
  return value
}

function rejected(message: string): RejectedMutationError {
  return new RejectedMutationError(message)
}
