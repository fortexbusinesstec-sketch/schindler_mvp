import db from '../lib/db'
import { hashPassword } from '../lib/mobile/security/passwords'
import { shouldSkipPasswordMigration } from '../lib/mobile/security/password-migration'

async function hashUserPasswords() {
  const result = await db.execute({
    sql: 'SELECT id, password FROM users',
    args: [],
  })

  let migrated = 0
  let skipped = 0

  for (const row of result.rows) {
    const user = row as Record<string, unknown>
    const password = user.password
    if (shouldSkipPasswordMigration(password)) {
      skipped++
      continue
    }

    await db.execute({
      sql: 'UPDATE users SET password = ? WHERE id = ?',
      args: [await hashPassword(password as string), String(user.id)],
    })
    migrated++
  }

  console.log(`Password migration complete: ${migrated} migrated, ${skipped} skipped`)
}

hashUserPasswords().catch(() => {
  console.error('Password migration failed')
  process.exitCode = 1
})
