import { db } from '@/lib/db'
import { cleanupExpiredUploads } from '@/lib/mobile/uploads/upload-service'

async function main(): Promise<void> {
  const result = await cleanupExpiredUploads({ client: db })
  console.log(`Expired mobile uploads deleted: ${result.deleted}`)
}

main().catch(() => {
  console.error('Expired mobile upload cleanup failed')
  process.exitCode = 1
})
