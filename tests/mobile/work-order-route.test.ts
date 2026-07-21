import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ createWorkOrder: vi.fn() }))

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/mobile/orders/work-order-service', () => ({
  createWorkOrder: mocks.createWorkOrder,
}))
vi.mock('@/lib/auth/guards', () => ({
  requireAdminRequest: vi.fn(async () => ({ ok: true, user: { id: 'admin-1', role: 'ADMIN' } })),
}))

import { POST } from '@/app/api/work-orders/route'

const validPayload = {
  work_order_type: 'CORRECTIVE',
  creation_source: 'AHEAD',
  client_id: 'client-1',
  cost_center_id: 'cost-center-1',
  equipment_id: 'equipment-1',
  component_id: 'component-1',
  action_type: 'REPLACEMENT',
  corrective_justification: 'Brake is worn',
  assigned_technician_id: 'technician-1',
  status: 'pending',
}

describe('POST /api/work-orders', () => {
  beforeEach(() => mocks.createWorkOrder.mockReset())

  it('validates the web payload, delegates creation, and preserves the web success contract', async () => {
    mocks.createWorkOrder.mockResolvedValueOnce({
      workOrder: { id: 'WO-1', ...validPayload },
      taskCount: 1,
      warning: null,
    })

    const response = await POST(new Request('https://example.test/api/work-orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(validPayload),
    }))

    expect(response.status).toBe(200)
    expect(mocks.createWorkOrder).toHaveBeenCalledWith(validPayload)
    await expect(response.json()).resolves.toEqual({
      success: true,
      workOrder: { id: 'WO-1', ...validPayload },
      taskCount: 1,
      warning: null,
    })
  })

  it('rejects invalid corrective payloads before calling the service', async () => {
    const response = await POST(new Request('https://example.test/api/work-orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...validPayload, corrective_justification: '  ' }),
    }))

    expect(response.status).toBe(400)
    expect(mocks.createWorkOrder).not.toHaveBeenCalled()
  })
})
