import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const adminRoutes = [
  'app/api/attachments/route.ts',
  'app/api/clean-db/route.ts',
  'app/api/company/route.ts',
  'app/api/references/route.ts',
  'app/api/clients/route.ts',
  'app/api/clients/[id]/route.ts',
  'app/api/components/route.ts',
  'app/api/components/[id]/route.ts',
  'app/api/cost-centers/route.ts',
  'app/api/cost-centers/[id]/route.ts',
  'app/api/create-users/route.ts',
  'app/api/dashboard/route.ts',
  'app/api/equipment/route.ts',
  'app/api/equipment/[id]/route.ts',
  'app/api/equipment/list/route.ts',
  'app/api/equipment/[id]/components/route.ts',
  'app/api/equipment-components/route.ts',
  'app/api/init-db/route.ts',
  'app/api/reports/route.ts',
  'app/api/seed-all/route.ts',
  'app/api/seed-db/route.ts',
  'app/api/sync-db/route.ts',
  'app/api/test-db/route.ts',
  'app/api/test-users/route.ts',
  'app/api/technicians/route.ts',
  'app/api/work-orders/route.ts',
  'app/api/work-orders/[id]/route.ts',
  'app/api/work-orders/seed-demo/route.ts',
] as const

describe('administrative API authorization inventory', () => {
  it.each(adminRoutes)('%s invokes the admin guard before parsing a body or querying its database', async (route) => {
    const source = await readFile(path.join(process.cwd(), route), 'utf8')
    const guard = source.indexOf(route === 'app/api/attachments/route.ts'
      ? 'requireTechnicianOrAdminForOrder'
      : 'const access = await requireAdminRequest')
    const body = source.indexOf('request.json()')
    const database = source.indexOf('db.execute')

    expect(guard).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(body === -1 ? Number.MAX_SAFE_INTEGER : body)
    if (database !== -1) expect(guard).toBeLessThan(database)
  })
})
