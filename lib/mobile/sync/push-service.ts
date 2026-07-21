import { randomUUID } from 'node:crypto'

import type { Client, InStatement, Transaction } from '@libsql/client'

import { db } from '@/lib/db'
import type { MobileMutation, MutationResult } from '@/lib/mobile/contracts'
import {
  handlers,
  parseMutationPayload,
  RejectedMutationError,
  targetForPayload,
  type HandlerWrite,
  type MutationTarget,
  type OrderSnapshot,
} from '@/lib/mobile/sync/mutation-handlers'

export type PushDatabase = Pick<Client, 'execute' | 'transaction'>

export interface PushMutationsInput {
  userId: string
  deviceId: string | null
  mutations: MobileMutation[]
}

export interface PushMutationsOptions {
  client?: PushDatabase
  createId?: () => string
  /** Retained for compatibility; write-lease timing is database-authoritative. */
  now?: () => Date
  monotonicNow?: () => number
  sleep?: (milliseconds: number) => Promise<void>
  leaseTtlMs?: number
  maxLeaseWaitMs?: number
}

const MAX_WRITE_RETRIES = 5
const LOCK_KEY = 'mobile-push-write'
const DEFAULT_LEASE_TTL_MS = 30_000
const DEFAULT_MAX_LEASE_WAIT_MS = 5_000

export class MobileSyncBusyError extends Error {
  constructor() {
    super('Mobile synchronization is busy; retry shortly')
    this.name = 'MobileSyncBusyError'
  }
}

type PushRuntime = {
  monotonicNow: () => number
  sleep: (milliseconds: number) => Promise<void>
  leaseTtlMs: number
  maxLeaseWaitMs: number
}

export async function pushMutations(
  input: PushMutationsInput,
  options: PushMutationsOptions = {},
): Promise<MutationResult[]> {
  const client = options.client ?? db
  const createId = options.createId ?? randomUUID
  const runtime: PushRuntime = {
    monotonicNow: options.monotonicNow ?? (() => globalThis.performance.now()),
    sleep: options.sleep ?? ((milliseconds) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))),
    leaseTtlMs: options.leaseTtlMs ?? DEFAULT_LEASE_TTL_MS,
    maxLeaseWaitMs: options.maxLeaseWaitMs ?? DEFAULT_MAX_LEASE_WAIT_MS,
  }
  const results: MutationResult[] = []
  for (const mutation of input.mutations) {
    results.push(await pushOne(client, input, mutation, createId, runtime))
  }
  return results
}

async function pushOne(
  client: PushDatabase,
  input: PushMutationsInput,
  mutation: MobileMutation,
  createId: () => string,
  runtime: PushRuntime,
): Promise<MutationResult> {
  const leaseId = randomUUID()
  await acquireWriteLease(client, leaseId, runtime)
  try {
    return await pushOneWithRetry(client, input, mutation, createId)
  } finally {
    await releaseWriteLease(client, leaseId, runtime)
  }
}

async function pushOneWithRetry(
  client: PushDatabase,
  input: PushMutationsInput,
  mutation: MobileMutation,
  createId: () => string,
): Promise<MutationResult> {
  let lastError: unknown
  for (let attempt = 0; attempt < MAX_WRITE_RETRIES; attempt++) {
    try {
      return await pushOneAttempt(client, input, mutation, createId)
    } catch (error) {
      lastError = error
      if (!isRetriableWriteError(error) || attempt === MAX_WRITE_RETRIES - 1) throw error
      await retryDelay(attempt, mutation.mutation_id)
    }
  }
  throw lastError
}

async function acquireWriteLease(client: PushDatabase, leaseId: string, runtime: PushRuntime): Promise<void> {
  const startedAt = runtime.monotonicNow()
  while (true) {
    try {
      if (runtime.monotonicNow() - startedAt >= runtime.maxLeaseWaitMs) throw new MobileSyncBusyError()
      const inserted = await client.execute({
        sql: `INSERT OR IGNORE INTO mobile_sync_locks (lock_key, lease_id, expires_at)
              VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', julianday('now') + (? / 86400000.0)))`,
        args: [LOCK_KEY, leaseId, runtime.leaseTtlMs],
      })
      if (inserted.rowsAffected === 1) return
      const takenOver = await client.execute({
        sql: `UPDATE mobile_sync_locks
              SET lease_id = ?, expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', julianday('now') + (? / 86400000.0))
              WHERE lock_key = ? AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
        args: [leaseId, runtime.leaseTtlMs, LOCK_KEY],
      })
      if (takenOver.rowsAffected === 1) return
    } catch (error) {
      if (error instanceof MobileSyncBusyError) throw error
      if (!isRetriableWriteError(error)) throw error
    }
    const remainingBudget = runtime.maxLeaseWaitMs - (runtime.monotonicNow() - startedAt)
    if (remainingBudget <= 0) throw new MobileSyncBusyError()
    const lease = await client.execute({
      sql: `SELECT MAX(1, CAST((julianday(expires_at) - julianday('now')) * 86400000 AS INTEGER)) AS wait_ms
            FROM mobile_sync_locks WHERE lock_key = ?`,
      args: [LOCK_KEY],
    })
    const observedDelay = numberValue(lease.rows[0]?.wait_ms) ?? 10
    await runtime.sleep(Math.min(observedDelay, remainingBudget, 25))
  }
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

async function releaseWriteLease(client: PushDatabase, leaseId: string, runtime: PushRuntime): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await client.execute({
        sql: 'DELETE FROM mobile_sync_locks WHERE lock_key = ? AND lease_id = ?',
        args: [LOCK_KEY, leaseId],
      })
      return
    } catch (error) {
      if (!isRetriableWriteError(error)) return
      await runtime.sleep(10 * (attempt + 1))
    }
  }
  // The lease expires, so a process crash or persistent release failure cannot block sync permanently.
}

async function pushOneAttempt(
  client: PushDatabase,
  input: PushMutationsInput,
  mutation: MobileMutation,
  createId: () => string,
): Promise<MutationResult> {
  const transaction = await client.transaction('write')
  try {
    const duplicate = await processedResult(transaction, input.userId, mutation.mutation_id)
    if (duplicate) {
      await transaction.rollback()
      return { ...duplicate, status: 'duplicate' }
    }

    let payload
    try {
      payload = parseMutationPayload(mutation)
      validOccurredAt(mutation.occurred_at)
    } catch (error) {
      return await commitRejected(transaction, mutation, input.userId, 0, messageFor(error), createId)
    }

    const order = await findOrder(transaction, mutation.work_order_id)
    if (!order) return await commitRejected(transaction, mutation, input.userId, 0, 'Work order was not found', createId)

    if (order.status === 'cancelled' || order.status === 'completed') {
      return await commitConflict(transaction, mutation, input.userId, order, 'Work order is no longer active', createId)
    }
    if (order.assignedTechnicianId !== input.userId) {
      if (await wasPreviouslyAssigned(transaction, order.id, input.userId)) {
        return await commitConflict(transaction, mutation, input.userId, order, 'Work order assignment changed', createId)
      }
      return await commitRejected(transaction, mutation, input.userId, order.revision, 'Work order is not assigned to this technician', createId)
    }
    if (mutation.base_revision !== order.revision && !canMergeStaleMutation(mutation, order)) {
      return await commitConflict(transaction, mutation, input.userId, order, 'Work order revision conflict', createId)
    }
    const target = targetForPayload(payload, input.userId, order.id, mutation.mutation_id)
    if (mutation.base_revision !== order.revision && target &&
      await targetChangedSince(transaction, order.id, mutation.base_revision, order.revision, target)) {
      return await commitConflict(transaction, mutation, input.userId, order, 'Work order revision conflict', createId)
    }

    try {
      const write = await handlers[mutation.type]({ transaction, mutation, payload, order, userId: input.userId, deviceId: input.deviceId })
      return await commitApplied(transaction, mutation, input.userId, order, write, target, createId)
    } catch (error) {
      if (error instanceof RejectedMutationError) {
        if (error.message === 'Task rules have changed') {
          return await commitConflict(transaction, mutation, input.userId, order, error.message, createId)
        }
        return await commitRejected(transaction, mutation, input.userId, order.revision, error.message, createId)
      }
      throw error
    }
  } catch (error) {
    if (!transaction.closed) await transaction.rollback()
    throw error
  } finally {
    if (!transaction.closed) transaction.close()
  }
}

async function commitApplied(
  transaction: Transaction,
  mutation: MobileMutation,
  userId: string,
  order: OrderSnapshot,
  write: HandlerWrite,
  target: MutationTarget | null,
  createId: () => string,
): Promise<MutationResult> {
  const revision = order.revision + 1
  const result: MutationResult = { mutation_id: mutation.mutation_id, status: 'applied', server_revision: revision }
  for (const statement of write.statements) await transaction.execute(statement)
  const revisionWrite = await transaction.execute({
    sql: 'UPDATE work_orders SET server_revision = ?, updated_at = ? WHERE id = ? AND server_revision = ?',
    args: [revision, mutation.occurred_at, order.id, order.revision],
  })
  if (revisionWrite.rowsAffected !== 1) throw new RetryMutationError()
  await transaction.execute(changeLogStatement(order.id, write.operation, revision, withTarget(write.payload, target)))
  await transaction.execute(processedStatement(createId(), mutation.mutation_id, userId, result))
  await transaction.commit()
  return result
}

async function commitConflict(
  transaction: Transaction,
  mutation: MobileMutation,
  userId: string,
  order: OrderSnapshot,
  message: string,
  createId: () => string,
): Promise<MutationResult> {
  const revision = order.revision + 1
  const result: MutationResult = { mutation_id: mutation.mutation_id, status: 'conflict', server_revision: revision, message }
  const conflictPayload = {
    mutation_id: mutation.mutation_id,
    type: mutation.type,
    occurred_at: mutation.occurred_at,
    payload: mutation.payload,
    message,
  }
  await transaction.execute({
    sql: `INSERT INTO work_order_conflicts (
            id, work_order_id, mutation_id, client_revision, server_revision, conflict_json
          ) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [createId(), order.id, mutation.mutation_id, mutation.base_revision, order.revision, JSON.stringify(conflictPayload)],
  })
  const revisionWrite = await transaction.execute({
    sql: `UPDATE work_orders SET review_status = 'pending', server_revision = ?, updated_at = ?
          WHERE id = ? AND server_revision = ?`,
    args: [revision, mutation.occurred_at, order.id, order.revision],
  })
  if (revisionWrite.rowsAffected !== 1) throw new RetryMutationError()
  await transaction.execute(changeLogStatement(order.id, 'CONFLICT', revision, conflictPayload))
  await transaction.execute(processedStatement(createId(), mutation.mutation_id, userId, result))
  await transaction.commit()
  return result
}

async function commitRejected(
  transaction: Transaction,
  mutation: MobileMutation,
  userId: string,
  revision: number,
  message: string,
  createId: () => string,
): Promise<MutationResult> {
  const result: MutationResult = { mutation_id: mutation.mutation_id, status: 'rejected', server_revision: revision, message }
  await transaction.execute(processedStatement(createId(), mutation.mutation_id, userId, result))
  await transaction.commit()
  return result
}

function processedStatement(id: string, mutationId: string, userId: string, result: MutationResult): InStatement {
  return {
    sql: 'INSERT INTO processed_mutations (id, mutation_id, user_id, response_json) VALUES (?, ?, ?, ?)',
    args: [id, mutationId, userId, JSON.stringify(result)],
  }
}

function changeLogStatement(
  workOrderId: string,
  operation: string,
  revision: number,
  payload: Record<string, unknown>,
): InStatement {
  return {
    sql: `INSERT INTO mobile_change_log (
            work_order_id, entity_type, entity_id, operation, revision, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [workOrderId, 'WORK_ORDER', workOrderId, operation, revision, JSON.stringify(payload)],
  }
}

async function processedResult(transaction: Transaction, userId: string, mutationId: string): Promise<MutationResult | null> {
  const row = (await transaction.execute({
    sql: 'SELECT response_json FROM processed_mutations WHERE user_id = ? AND mutation_id = ?',
    args: [userId, mutationId],
  })).rows[0]
  if (!row || typeof row.response_json !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(row.response_json)
    if (!isMutationResult(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

async function findOrder(transaction: Transaction, workOrderId: string): Promise<OrderSnapshot | null> {
  const row = (await transaction.execute({
    sql: `SELECT id, assigned_technician_id, status, server_revision
          FROM work_orders WHERE id = ?`,
    args: [workOrderId],
  })).rows[0]
  if (!row || typeof row.id !== 'string' || typeof row.assigned_technician_id !== 'string' ||
    typeof row.status !== 'string' || typeof row.server_revision !== 'number') return null
  return { id: row.id, assignedTechnicianId: row.assigned_technician_id, status: row.status, revision: row.server_revision }
}

async function wasPreviouslyAssigned(transaction: Transaction, workOrderId: string, userId: string): Promise<boolean> {
  const rows = (await transaction.execute({
    sql: 'SELECT payload_json FROM mobile_change_log WHERE work_order_id = ?',
    args: [workOrderId],
  })).rows
  return rows.some((row) => assignmentPayloadIncludes(row.payload_json, userId))
}

function canMergeStaleMutation(mutation: MobileMutation, order: OrderSnapshot): boolean {
  return (order.status === 'assigned' || order.status === 'in_progress') &&
    (
      mutation.type === 'SAVE_RESPONSE' ||
      mutation.type === 'ADD_MATERIAL' ||
      mutation.type === 'UPDATE_MATERIAL' ||
      mutation.type === 'REMOVE_MATERIAL' ||
      mutation.type === 'REGISTER_ATTACHMENT' ||
      mutation.type === 'SAVE_SIGNATURE' ||
      mutation.type === 'COMPLETE_ORDER'
    )
}

function validOccurredAt(value: string): void {
  if (!Number.isFinite(Date.parse(value))) throw new RejectedMutationError('occurred_at must be an ISO timestamp')
}

function messageFor(error: unknown): string {
  return error instanceof RejectedMutationError ? error.message : 'Mutation payload is invalid'
}

function isMutationResult(value: unknown): value is MutationResult {
  return typeof value === 'object' && value !== null &&
    typeof (value as MutationResult).mutation_id === 'string' &&
    typeof (value as MutationResult).server_revision === 'number' &&
    ['applied', 'duplicate', 'conflict', 'rejected'].includes((value as MutationResult).status)
}

async function targetChangedSince(
  transaction: Transaction,
  workOrderId: string,
  baseRevision: number,
  currentRevision: number,
  target: MutationTarget,
): Promise<boolean> {
  const rows = (await transaction.execute({
    sql: `SELECT operation, payload_json FROM mobile_change_log
          WHERE work_order_id = ? AND revision > ? AND revision <= ?`,
    args: [workOrderId, baseRevision, currentRevision],
  })).rows
  return rows.some((row) => {
    const changed = targetFromLog(row.operation, row.payload_json)
    return changed?.kind === target.kind && changed.id === target.id
  })
}

function targetFromLog(operation: unknown, value: unknown): MutationTarget | null {
  if (typeof value !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const payload = parsed as Record<string, unknown>
    const target = payload.target
    if (typeof target === 'object' && target !== null && !Array.isArray(target)) {
      const candidate = target as Record<string, unknown>
      if ((candidate.kind === 'task' || candidate.kind === 'material') && typeof candidate.id === 'string') {
        return { kind: candidate.kind, id: candidate.id }
      }
    }
    if (operation === 'SAVE_RESPONSE' && typeof payload.task_id === 'string') return { kind: 'task', id: payload.task_id }
    if (
      (operation === 'ADD_MATERIAL' || operation === 'UPDATE_MATERIAL' || operation === 'REMOVE_MATERIAL') &&
      typeof payload.material_id === 'string'
    ) {
      return { kind: 'material', id: payload.material_id }
    }
    return null
  } catch {
    return null
  }
}

function withTarget(payload: Record<string, unknown>, target: MutationTarget | null): Record<string, unknown> {
  return target ? { ...payload, target } : payload
}

class RetryMutationError extends Error {
  constructor() {
    super('The work order changed during synchronization')
  }
}

function isRetriableWriteError(error: unknown): boolean {
  for (const candidate of errorChain(error)) {
    if (candidate instanceof RetryMutationError) return true
    if (typeof candidate === 'object' && candidate !== null && 'code' in candidate && candidate.code === 'SQLITE_BUSY') return true
    const message = typeof candidate === 'object' && candidate !== null && 'message' in candidate &&
      typeof candidate.message === 'string' ? candidate.message : String(candidate)
    if (message.includes('SQLITE_BUSY') || message.includes('processed_mutations') && message.includes('UNIQUE constraint')) return true
  }
  return false
}

function errorChain(error: unknown): unknown[] {
  const chain: unknown[] = []
  let current = error
  while (current && typeof current === 'object' && !chain.includes(current)) {
    chain.push(current)
    current = 'cause' in current ? current.cause : null
  }
  return chain
}

async function retryDelay(attempt: number, mutationId: string): Promise<void> {
  const stagger = Number.parseInt(mutationId.at(-1) ?? '0', 16) * 7
  await new Promise<void>((resolve) => setTimeout(resolve, 25 * (attempt + 1) + stagger))
}

function assignmentPayloadIncludes(value: unknown, userId: string): boolean {
  if (typeof value !== 'string') return false
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return false
    const payload = parsed as Record<string, unknown>
    return payload.assigned_technician_id === userId ||
      payload.previous_assigned_technician_id === userId ||
      payload.assignedTechnicianId === userId ||
      payload.previousAssignedTechnicianId === userId
  } catch {
    return false
  }
}
