import { randomUUID } from 'node:crypto'

import type { Client, InStatement, Transaction } from '@libsql/client'

import { db } from '@/lib/db'
import type { MobileMutation, MutationResult } from '@/lib/mobile/contracts'
import {
  handlers,
  parseMutationPayload,
  RejectedMutationError,
  type HandlerWrite,
  type OrderSnapshot,
} from '@/lib/mobile/sync/mutation-handlers'

export type PushDatabase = Pick<Client, 'transaction'>

export interface PushMutationsInput {
  userId: string
  deviceId: string | null
  mutations: MobileMutation[]
}

export interface PushMutationsOptions {
  client?: PushDatabase
  createId?: () => string
}

const pushQueues = new WeakMap<PushDatabase, Promise<void>>()

export async function pushMutations(
  input: PushMutationsInput,
  options: PushMutationsOptions = {},
): Promise<MutationResult[]> {
  const client = options.client ?? db
  const createId = options.createId ?? randomUUID
  return serializeClientPush(client, async () => {
    const results: MutationResult[] = []
    for (const mutation of input.mutations) {
      results.push(await pushOne(client, input, mutation, createId))
    }
    return results
  })
}

async function serializeClientPush<T>(client: PushDatabase, operation: () => Promise<T>): Promise<T> {
  const previous = pushQueues.get(client) ?? Promise.resolve()
  let releaseCurrent!: () => void
  const current = new Promise<void>((resolve) => { releaseCurrent = resolve })
  pushQueues.set(client, current)

  await previous
  try {
    return await operation()
  } finally {
    releaseCurrent()
    if (pushQueues.get(client) === current) pushQueues.delete(client)
  }
}

async function pushOne(
  client: PushDatabase,
  input: PushMutationsInput,
  mutation: MobileMutation,
  createId: () => string,
): Promise<MutationResult> {
  const transaction = await client.transaction('write')
  try {
    const duplicate = await processedResult(transaction, mutation.mutation_id)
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

    try {
      const write = await handlers[mutation.type]({ transaction, mutation, payload, order, deviceId: input.deviceId })
      return await commitApplied(transaction, mutation, input.userId, order, write, createId)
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
  createId: () => string,
): Promise<MutationResult> {
  const revision = order.revision + 1
  const result: MutationResult = { mutation_id: mutation.mutation_id, status: 'applied', server_revision: revision }
  await transaction.batch([
    ...write.statements,
    {
      sql: 'UPDATE work_orders SET server_revision = ?, updated_at = ? WHERE id = ?',
      args: [revision, mutation.occurred_at, order.id],
    },
    changeLogStatement(order.id, write.operation, revision, write.payload),
    processedStatement(createId(), mutation.mutation_id, userId, result),
  ])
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
  await transaction.batch([
    {
      sql: `INSERT INTO work_order_conflicts (
              id, work_order_id, mutation_id, client_revision, server_revision, conflict_json
            ) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [createId(), order.id, mutation.mutation_id, mutation.base_revision, order.revision, JSON.stringify(conflictPayload)],
    },
    {
      sql: `UPDATE work_orders SET review_status = 'pending', server_revision = ?, updated_at = ? WHERE id = ?`,
      args: [revision, mutation.occurred_at, order.id],
    },
    changeLogStatement(order.id, 'CONFLICT', revision, conflictPayload),
    processedStatement(createId(), mutation.mutation_id, userId, result),
  ])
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
  await transaction.batch([processedStatement(createId(), mutation.mutation_id, userId, result)])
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

async function processedResult(transaction: Transaction, mutationId: string): Promise<MutationResult | null> {
  const row = (await transaction.execute({
    sql: 'SELECT response_json FROM processed_mutations WHERE mutation_id = ?',
    args: [mutationId],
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
  return order.status === 'assigned' && (mutation.type === 'SAVE_RESPONSE' || mutation.type === 'ADD_MATERIAL' || mutation.type === 'REMOVE_MATERIAL')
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
