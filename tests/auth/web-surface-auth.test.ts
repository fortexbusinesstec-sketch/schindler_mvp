import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

describe('web session surfaces', () => {
  it('uses the database-backed session for technician pages and the dashboard', async () => {
    for (const route of ['app/tecnico/page.tsx', 'app/tecnico/orden/[id]/page.tsx', 'app/dashboard/page.tsx']) {
      const source = await readFile(path.join(process.cwd(), route), 'utf8')
      expect(source).toContain('readWebSession')
      expect(source).not.toMatch(/cookieStore\.get\('user_(id|role|name)'\)/)
    }
  })

  it('revokes sessions through the server action and retires the legacy cookie endpoint', async () => {
    for (const route of ['components/app-sidebar.tsx', 'app/tecnico/client.tsx', 'app/tecnico/orden/[id]/client.tsx']) {
      const source = await readFile(path.join(process.cwd(), route), 'utf8')
      expect(source).toContain('logoutAction')
      expect(source).not.toContain('/api/clear-cookies')
    }
    const retired = await readFile(path.join(process.cwd(), 'app/api/clear-cookies/route.ts'), 'utf8')
    expect(retired).toContain('status: 404')
  })

  it('authenticates attachment mutations before parsing multipart data or looking up attachments', async () => {
    const source = await readFile(path.join(process.cwd(), 'app/api/attachments/route.ts'), 'utf8')
    const post = source.slice(source.indexOf('export async function POST'), source.indexOf('export async function DELETE'))
    const deletion = source.slice(source.indexOf('export async function DELETE'))
    expect(post.indexOf('requireWebSessionRequest')).toBeLessThan(post.indexOf('boundedMultipartRequest'))
    expect(deletion.indexOf('requireWebSessionRequest')).toBeLessThan(deletion.indexOf('SELECT file_url'))
  })
})
