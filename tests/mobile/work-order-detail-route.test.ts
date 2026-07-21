import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  transaction: vi.fn(),
  transactionExecute: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
  close: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  default: {
    execute: mocks.execute,
    transaction: mocks.transaction,
  },
}))
vi.mock('@/lib/auth/guards', () => ({
  requireAdminRequest: vi.fn(async () => ({ ok: true, user: { id: 'admin-1', role: 'ADMIN' } })),
}))

import { DELETE, PUT } from '@/app/api/work-orders/[id]/route'

describe('PUT /api/work-orders/[id]', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset()
    mocks.transaction.mockResolvedValue({
      execute: mocks.transactionExecute,
      commit: mocks.commit,
      rollback: mocks.rollback,
      close: mocks.close,
      closed: false,
    })
    mocks.transactionExecute.mockResolvedValue({ rows: [{ assigned_technician_id: 'technician-1', server_revision: 4 }] })
  })

  it('atomically revisions and logs a cancellation/reassignment for incremental mobile sync', async () => {
    const response = await PUT(new Request('https://example.test/api/work-orders/WO-1', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'cancelled',
        assigned_technician_id: 'technician-2',
        visit_date_time: '2026-07-20T12:00:00.000Z',
        technician_observations: 'Reassigned after cancellation',
      }),
    }), { params: Promise.resolve({ id: 'WO-1' }) })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ success: true })
    expect(mocks.transaction).toHaveBeenCalledWith('write')
    expect(mocks.transactionExecute).toHaveBeenCalledTimes(3)

    const update = mocks.transactionExecute.mock.calls[1][0]
    expect(update.sql).toContain('server_revision = server_revision + 1')
    expect(update.args).toEqual(expect.arrayContaining(['cancelled', 'technician-2', 'WO-1']))

    const change = mocks.transactionExecute.mock.calls[2][0]
    expect(change.sql).toContain('INSERT INTO mobile_change_log')
    expect(change.args.slice(0, 5)).toEqual(['WO-1', 'WORK_ORDER', 'WO-1', 'UPDATE', 5])
    expect(JSON.parse(change.args[5])).toMatchObject({
      status: 'cancelled',
      previous_assigned_technician_id: 'technician-1',
      assigned_technician_id: 'technician-2',
    })
    expect(mocks.commit).toHaveBeenCalledOnce()
  })

  it('durably cancels instead of physically deleting and logs the mobile change atomically', async () => {
    const response = await DELETE(new Request('https://example.test/api/work-orders/WO-1', {
      method: 'DELETE',
    }), { params: Promise.resolve({ id: 'WO-1' }) })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ success: true })
    expect(mocks.transaction).toHaveBeenCalledWith('write')
    expect(mocks.transactionExecute).toHaveBeenCalledTimes(3)

    const update = mocks.transactionExecute.mock.calls[1][0]
    expect(update.sql).toContain('SET status = \'cancelled\'')
    expect(update.sql).not.toContain('DELETE FROM')
    expect(update.args).toEqual(expect.arrayContaining(['WO-1']))

    const change = mocks.transactionExecute.mock.calls[2][0]
    expect(change.args.slice(0, 5)).toEqual(['WO-1', 'WORK_ORDER', 'WO-1', 'CANCEL', 5])
    expect(JSON.parse(change.args[5])).toMatchObject({
      status: 'cancelled',
      previous_assigned_technician_id: 'technician-1',
      assigned_technician_id: 'technician-1',
    })
  })

  it('returns 404 when a work order cannot be cancelled', async () => {
    mocks.transactionExecute.mockResolvedValueOnce({ rows: [] })

    const response = await DELETE(new Request('https://example.test/api/work-orders/missing', {
      method: 'DELETE',
    }), { params: Promise.resolve({ id: 'missing' }) })

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Work order not found' })
    expect(mocks.commit).not.toHaveBeenCalled()
  })
})
