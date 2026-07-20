import db from '../lib/db'
import { hashPassword, isPasswordHash } from '../lib/mobile/security/passwords'

async function hashUserPasswords() {
  const result = await db.execute({
    sql: 'SELECT id, password FROM users',
    args: [],
  })

  let migrated = 0
  let skipped = 0

  for (const row of result.rows) {
    const user = row as Record<string, unknown>
    if (typeof user.password !== 'string') {
      skipped++
      continue
    }

    if (isPasswordHash(user.password)) {
      continue
    }

    await db.execute({
      sql: 'UPDATE users SET password = ? WHERE id = ?',
      args: [await hashPassword(user.password), String(user.id)],
    })
    migrated++
  }

  console.log(`Password migration complete: ${migrated} migrated, ${skipped} skipped`)
}

hashUserPasswords().catch(() => {
  console.error('Password migration failed')
  process.exitCode = 1
})
