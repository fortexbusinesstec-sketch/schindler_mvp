import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ execute: vi.fn(), requireAdminRequest: vi.fn() }))

vi.mock('@/lib/db', () => ({ db: { execute: mocks.execute }, default: { execute: mocks.execute } }))
vi.mock('@/lib/auth/guards', () => ({ requireAdminRequest: mocks.requireAdminRequest }))

import { GET as company } from '@/app/api/company/route'
import { POST as references } from '@/app/api/references/route'
import { GET as clients } from '@/app/api/clients/route'
import { GET as components } from '@/app/api/components/route'
import { GET as costCenters } from '@/app/api/cost-centers/route'
import { GET as equipment } from '@/app/api/equipment/route'
import { POST as equipmentComponents } from '@/app/api/equipment-components/route'
import { GET as reports } from '@/app/api/reports/route'
import { GET as dashboard } from '@/app/api/dashboard/route'
import { GET as technicians } from '@/app/api/technicians/route'

describe('representative administrative route groups', () => {
  beforeEach(() => {
    mocks.execute.mockReset()
    mocks.requireAdminRequest.mockReset()
    mocks.requireAdminRequest.mockResolvedValue({ ok: false, response: new Response(null, { status: 403 }) })
  })

  it('returns the guard response without querying a database across every administrative route group', async () => {
    const responses = await Promise.all([
      company(new Request('https://example.test/api/company')),
      references(new Request('https://example.test/api/references?table=model', { method: 'POST', body: '{}' })),
      clients(new Request('https://example.test/api/clients')),
      components(new Request('https://example.test/api/components')),
      costCenters(new Request('https://example.test/api/cost-centers')),
      equipment(new Request('https://example.test/api/equipment')),
      equipmentComponents(new Request('https://example.test/api/equipment-components', { method: 'POST', body: '{}' })),
      reports(new Request('https://example.test/api/reports')),
      dashboard(new Request('https://example.test/api/dashboard')),
      technicians(new Request('https://example.test/api/technicians')),
    ])

    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(403))
    expect(mocks.execute).not.toHaveBeenCalled()
  })
})
